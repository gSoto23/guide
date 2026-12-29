import { Inject, Injectable } from "@nestjs/common";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { SupportAccessView } from "@guidesk/contracts";
import { assertSafeMetadata, isStepUpFresh } from "@guidesk/domain";
import {
  closeSupportAccess,
  membership,
  openSupportAccessOf,
  securityEvent,
  sessionAssurance,
  SUPPORT_ACCESS_MINUTES,
  supportAccess,
  workspace,
  type DbHandle,
} from "@guidesk/db";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { DB_HANDLE } from "../database/database.module.js";
import { AdminLogService } from "./admin-log.service.js";
import type { StaffCaller } from "./businesses.service.js";

/** Entries per staff member per hour (spec 046 FR-C02). */
const ENTRIES_PER_HOUR = 10;

function view(row: { workspaceId: string; workspaceName: string; expiresAt: Date }) {
  return {
    workspaceId: row.workspaceId,
    workspaceName: row.workspaceName,
    expiresAt: row.expiresAt.toISOString(),
  };
}

/**
 * Support access (spec 046 part C, ADR-0018): a Guidesk administrator enters one host workspace for
 * 60 minutes with a passkey and a reason, and leaves with «Salir». The access row, the staff
 * flags and the session's assurance are owner only, so this runs on the owner connection, one
 * transaction per entry with its admin record and the owner's security event.
 */
@Injectable()
export class SupportAccessService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    private readonly log: AdminLogService,
    private readonly rateLimit: RateLimitService,
  ) {}

  /**
   * Opens an access (FR-C02, FR-C03). The passkey confirmation of the last 10 minutes is used up
   * by this entry: the session's assurance row is locked and stamped in the entry's transaction,
   * as for «Usuarios» changes. An open access of the same staff member ends as `replaced` (Q2).
   */
  async open(caller: StaffCaller, workspaceId: string, reason: string): Promise<SupportAccessView> {
    return this.handle.db.transaction(async (tx) => {
      const [assurance] = await tx
        .select({
          strongAuthAt: sessionAssurance.strongAuthAt,
          method: sessionAssurance.method,
          used: sessionAssurance.supportEntryAt,
        })
        .from(sessionAssurance)
        .where(eq(sessionAssurance.sessionId, caller.sessionId))
        .for("update");
      const fresh =
        assurance?.method === "passkey" &&
        isStepUpFresh(assurance.strongAuthAt) &&
        (!assurance.used ||
          (assurance.strongAuthAt !== null && assurance.used < assurance.strongAuthAt));
      if (!fresh) {
        throw new ApiProblem(403, "step_up_required", "Confirm it's you with your passkey.", {
          methods: ["passkey"],
        });
      }
      // Spec 047 FR-B08: only an entry with a fresh passkey counts toward the hourly limit, so a
      // stolen cookie alone can't use up a staff member's entries. A refusal here rolls back, so
      // the passkey confirmation isn't used up either.
      const limit = await this.rateLimit.consume(
        `support-entry:${caller.userId}`,
        ENTRIES_PER_HOUR,
        3600,
      );
      if (!limit.allowed) {
        throw new ApiProblem(429, "rate_limited", "Too many entries. Try again later.");
      }
      await tx
        .update(sessionAssurance)
        .set({ supportEntryAt: assurance.strongAuthAt })
        .where(eq(sessionAssurance.sessionId, caller.sessionId));

      const [account] = await tx
        .select({ name: workspace.name, status: workspace.status })
        .from(workspace)
        .where(eq(workspace.id, workspaceId))
        .limit(1);
      // A workspace pending deletion is not entered (FR-C02).
      if (!account || account.status !== "active") throw new ApiProblem(404, "not_found");
      const [member] = await tx
        .select({ role: membership.role })
        .from(membership)
        .where(and(eq(membership.workspaceId, workspaceId), eq(membership.userId, caller.userId)))
        .limit(1);
      // A member works there with their own role, never as support.
      if (member) {
        throw new ApiProblem(409, "conflict", "You're a member of this account.");
      }

      const open = await tx
        .select({ id: supportAccess.id })
        .from(supportAccess)
        .where(and(eq(supportAccess.staffUserId, caller.userId), isNull(supportAccess.endedAt)))
        .for("update");
      for (const row of open) await closeSupportAccess(tx, row.id, "replaced");

      const [row] = await tx
        .insert(supportAccess)
        .values({
          staffUserId: caller.userId,
          workspaceId,
          reason,
          openedAt: sql`now()`,
          expiresAt: sql`now() + make_interval(mins => ${SUPPORT_ACCESS_MINUTES})`,
        })
        .returning({ id: supportAccess.id, expiresAt: supportAccess.expiresAt });
      if (!row) throw new Error("support access insert returned no row");

      await this.log.record(
        {
          staffUserId: caller.userId,
          action: "support.opened",
          targetKind: "support_access",
          targetId: row.id,
          after: { workspaceId, reason, expiresAt: row.expiresAt.toISOString() },
        },
        tx,
      );
      const metadata = { supportAccessId: row.id };
      assertSafeMetadata(metadata, "support.access_opened");
      await tx.insert(securityEvent).values({
        type: "support.access_opened",
        outcome: "success",
        // The owner's log shows «Guidesk», never the staff member (FR-C22).
        actorUserId: null,
        workspaceId,
        targetType: "support_access",
        targetId: row.id,
        metadata,
      });
      return view({ workspaceId, workspaceName: account.name, expiresAt: row.expiresAt });
    });
  }

  /** «Salir» (FR-C04): ends the caller's open access, if any. */
  async exit(caller: StaffCaller): Promise<void> {
    await this.handle.db.transaction(async (tx) => {
      const open = await tx
        .select({ id: supportAccess.id })
        .from(supportAccess)
        .where(and(eq(supportAccess.staffUserId, caller.userId), isNull(supportAccess.endedAt)))
        .for("update");
      for (const row of open) await closeSupportAccess(tx, row.id, "exit");
    });
  }

  /** The caller's open access, for the admin portal (FR-C05). */
  async current(userId: string): Promise<SupportAccessView | null> {
    const row = await openSupportAccessOf(this.handle.db, userId);
    return row ? view(row) : null;
  }
}
