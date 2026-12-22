import { Inject, Injectable } from "@nestjs/common";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { StaffAdministrator, StaffInvitationView, StaffUsers } from "@guidesk/contracts";
import {
  assertSafeMetadata,
  isStepUpFresh,
  type AdminActionType,
  type SecurityEventType,
} from "@guidesk/domain";
import {
  securityEvent,
  session,
  sessionAssurance,
  STAFF_INVITATION_DAYS,
  staffInvitation,
  user,
  type DbHandle,
  type Transaction,
} from "@guidesk/db";
import { renderStaffInvitation, toEmailLocale } from "@guidesk/emails";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { DB_HANDLE } from "../database/database.module.js";
import { OutboxService } from "../notifications/outbox.service.js";
import { AdminLogService } from "./admin-log.service.js";
import type { StaffCaller } from "./businesses.service.js";

/** Changes on «Usuarios» per master per hour (design D1). */
const CHANGES_PER_HOUR = 10;
const DAY_MS = 86_400_000;

type InvitationRow = typeof staffInvitation.$inferSelect;

/** An invitation older than this can no longer be accepted (D1 review, change 1). */
const stillValid = sql`${staffInvitation.createdAt} > now() - make_interval(days => ${STAFF_INVITATION_DAYS})`;

/**
 * «Usuarios» (spec 039, design D1 as the auditor approved it): every administrator reads the list;
 * only the master invites an email or removes an administrator or an invitation, each change with
 * its own passkey confirmation. Staff flags, invitations and the session's assurance are owner
 * only, so everything here runs on the owner connection, in one transaction per change with its
 * security event and admin record. An invited account becomes staff at its first admin request
 * (`accept`), with a verified email, within 7 days. No email reaches an event or the admin log.
 */
@Injectable()
export class StaffUsersService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    private readonly log: AdminLogService,
    private readonly outbox: OutboxService,
    private readonly rateLimit: RateLimitService,
  ) {}

  async list(callerId: string): Promise<StaffUsers> {
    const db = this.handle.db;
    const admins = await db
      .select({ userId: user.id, name: user.name, email: user.email, master: user.isMaster })
      .from(user)
      .where(eq(user.isStaff, true))
      .orderBy(desc(user.isMaster), asc(user.name), asc(user.id));
    const invitations = await db
      .select()
      .from(staffInvitation)
      .where(inArray(staffInvitation.status, ["pending", "accepted"]))
      .orderBy(desc(staffInvitation.createdAt));
    const names = await this.namesOf(invitations.map((row) => row.createdBy));
    const now = Date.now();
    const administrators: StaffAdministrator[] = admins.map((admin) => {
      // Who added them: their latest accepted invitation; none for the terminal's grants.
      const added = invitations.find(
        (row) => row.status === "accepted" && row.acceptedUserId === admin.userId,
      );
      return {
        ...admin,
        addedBy: added?.createdBy ? (names.get(added.createdBy) ?? null) : null,
        addedAt: added?.acceptedAt?.toISOString() ?? null,
      };
    });
    const pending: StaffInvitationView[] = invitations
      .filter((row) => row.status === "pending")
      .map((row) => invitationView(row, names, now));
    const master = admins.find((admin) => admin.master);
    return {
      administrators,
      invitations: pending,
      canManage: master?.userId === callerId,
      // An account signed in by email code may have no name: its email stands in.
      masterName: master ? master.name || master.email : null,
    };
  }

  async invite(caller: StaffCaller, email: string): Promise<StaffInvitationView> {
    await this.countChange(caller);
    const { row, locale } = await this.change(caller, async (tx) => {
      const [admin] = await tx
        .select({ id: user.id })
        .from(user)
        .where(and(sql`lower(${user.email}) = ${email}`, eq(user.isStaff, true)))
        .limit(1);
      if (admin) {
        throw new ApiProblem(409, "already_admin", "That email is already an administrator.");
      }
      // An expired invitation leaves room for a new one to the same email.
      await tx
        .update(staffInvitation)
        .set({ status: "removed", removedAt: new Date() })
        .where(
          and(
            eq(staffInvitation.email, email),
            eq(staffInvitation.status, "pending"),
            sql`NOT (${stillValid})`,
          ),
        );
      const [created] = await tx
        .insert(staffInvitation)
        .values({ email, createdBy: caller.userId })
        .onConflictDoNothing()
        .returning();
      if (!created) {
        throw new ApiProblem(409, "already_invited", "That email already has an invitation.");
      }
      await this.record(tx, caller.userId, "staff.invited", "staff_invitation", created.id, {
        after: { status: "pending" },
      });
      const [account] = await tx
        .select({ language: user.preferredLanguage })
        .from(user)
        .where(sql`lower(${user.email}) = ${email}`)
        .limit(1);
      return { row: created, locale: toEmailLocale(account?.language ?? null) };
    });
    // To the invited address only, once the invitation is stored: no token, only the address.
    const rendered = await renderStaffInvitation(locale, {
      signInUrl: `${this.config.PORTAL_URL}/${locale}/sign-in?to=admin`,
    });
    await this.outbox.enqueueEmail({
      to: email,
      ...rendered,
      template: "network.staff_invitation",
    });
    const names = await this.namesOf([row.createdBy]);
    return invitationView(row, names, Date.now());
  }

  async remove(caller: StaffCaller, userId: string): Promise<void> {
    await this.countChange(caller);
    await this.change(caller, async (tx) => {
      const [target] = await tx
        .select({ id: user.id, isStaff: user.isStaff, isMaster: user.isMaster })
        .from(user)
        .where(eq(user.id, userId))
        .for("update");
      if (target?.isStaff !== true) throw new ApiProblem(404, "not_found");
      // Only the master gets here, so removing yourself is removing the master.
      if (target.isMaster || target.id === caller.userId) {
        throw new ApiProblem(409, "master_protected", "The master administrator can't be removed.");
      }
      await tx
        .update(user)
        .set({ isStaff: false, updatedAt: new Date() })
        .where(eq(user.id, userId));
      // Removal is the tool for a compromised account: every session ends (D1 review, answer b).
      await tx.delete(session).where(eq(session.userId, userId));
      await this.record(tx, caller.userId, "staff.removed", "user", userId, {
        before: { status: "staff" },
        after: { status: "removed" },
      });
    });
  }

  async removeInvitation(caller: StaffCaller, invitationId: string): Promise<void> {
    await this.countChange(caller);
    await this.change(caller, async (tx) => {
      const [row] = await tx
        .update(staffInvitation)
        .set({ status: "removed", removedAt: new Date() })
        .where(and(eq(staffInvitation.id, invitationId), eq(staffInvitation.status, "pending")))
        .returning({ id: staffInvitation.id });
      if (!row) throw new ApiProblem(404, "not_found");
      await this.record(tx, caller.userId, "staff.invitation_removed", "staff_invitation", row.id, {
        before: { status: "pending" },
        after: { status: "removed" },
      });
    });
  }

  /**
   * An account that isn't staff, at an admin request: with a verified email that has a pending
   * invitation of the last 7 days, it becomes staff in one transaction, the invitation accepted,
   * with the master who invited as the actor. The single UPDATE takes the invitation only while
   * it is still pending and valid, so one removed or expired at the same moment is never taken.
   */
  async accept(userId: string): Promise<boolean> {
    const [account] = await this.handle.db
      .select({ email: user.email, verified: user.emailVerified })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (!account?.verified) return false;
    const email = account.email.trim().toLowerCase();
    return this.handle.db.transaction(async (tx) => {
      const [invitation] = await tx
        .update(staffInvitation)
        .set({ status: "accepted", acceptedAt: new Date(), acceptedUserId: userId })
        .where(
          and(eq(staffInvitation.email, email), eq(staffInvitation.status, "pending"), stillValid),
        )
        .returning({ id: staffInvitation.id, createdBy: staffInvitation.createdBy });
      if (!invitation) return false;
      await tx
        .update(user)
        .set({ isStaff: true, updatedAt: new Date() })
        .where(eq(user.id, userId));
      await this.record(tx, invitation.createdBy ?? userId, "staff.added", "user", userId, {
        before: { status: "invited" },
        after: { status: "staff" },
        actorUserId: invitation.createdBy,
      });
      return true;
    });
  }

  /**
   * One administrator change, with the identity step it uses up (D1 review, answer a): the
   * session's assurance row is locked, the passkey confirmation must be recent and newer than the
   * one the last change used, and the change stamps it in the same transaction. Two requests sent
   * together after one confirmation: the second waits for the lock and finds it used. A refused
   * change rolls back and leaves the confirmation unused.
   */
  private change<T>(caller: StaffCaller, write: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.handle.db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          strongAuthAt: sessionAssurance.strongAuthAt,
          method: sessionAssurance.method,
          used: sessionAssurance.staffChangeAt,
        })
        .from(sessionAssurance)
        .where(eq(sessionAssurance.sessionId, caller.sessionId))
        .for("update");
      const fresh =
        row?.method === "passkey" &&
        isStepUpFresh(row.strongAuthAt) &&
        (!row.used || (row.strongAuthAt !== null && row.used < row.strongAuthAt));
      if (!fresh) {
        throw new ApiProblem(403, "step_up_required", "Confirm it's you with your passkey.", {
          methods: ["passkey"],
        });
      }
      // The confirmation's own time, so the next change needs a newer one whatever the clocks say.
      await tx
        .update(sessionAssurance)
        .set({ staffChangeAt: row.strongAuthAt })
        .where(eq(sessionAssurance.sessionId, caller.sessionId));
      return write(tx);
    });
  }

  private async countChange(caller: StaffCaller): Promise<void> {
    const limit = await this.rateLimit.consume(
      `staff-change:${caller.userId}`,
      CHANGES_PER_HOUR,
      3600,
    );
    if (!limit.allowed) {
      throw new ApiProblem(429, "rate_limited", "Too many changes. Try again later.");
    }
  }

  /** The change's security event and admin record, in its transaction; ids and status only. */
  private async record(
    tx: Transaction,
    staffUserId: string,
    action: AdminActionType & `staff.${string}`,
    targetKind: "user" | "staff_invitation",
    targetId: string,
    values: {
      before?: Record<string, unknown>;
      after?: Record<string, unknown>;
      actorUserId?: string | null;
    },
  ): Promise<void> {
    const type: SecurityEventType = {
      "staff.invited": "staff.invited",
      "staff.invitation_removed": "staff.invitation_removed",
      "staff.added": "staff.granted",
      "staff.removed": "staff.revoked",
    }[action] as SecurityEventType;
    assertSafeMetadata({}, type);
    await tx.insert(securityEvent).values({
      type,
      outcome: "success",
      actorUserId: values.actorUserId === undefined ? staffUserId : values.actorUserId,
      targetType: targetKind,
      targetId,
      metadata: {},
    });
    await this.log.record(
      {
        staffUserId,
        action,
        targetKind,
        targetId,
        before: values.before ?? null,
        after: values.after ?? null,
      },
      tx,
    );
  }

  private async namesOf(ids: (string | null)[]): Promise<Map<string, string>> {
    const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
    if (wanted.length === 0) return new Map();
    const rows = await this.handle.db
      .select({ id: user.id, name: user.name, email: user.email })
      .from(user)
      .where(inArray(user.id, wanted));
    return new Map(rows.map((row) => [row.id, row.name || row.email]));
  }
}

function invitationView(
  row: InvitationRow,
  names: Map<string, string>,
  now: number,
): StaffInvitationView {
  const expiresAt = new Date(row.createdAt.getTime() + STAFF_INVITATION_DAYS * DAY_MS);
  return {
    id: row.id,
    email: row.email,
    invitedBy: row.createdBy ? (names.get(row.createdBy) ?? null) : null,
    invitedAt: row.createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    expired: expiresAt.getTime() <= now,
  };
}
