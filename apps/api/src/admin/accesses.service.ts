import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, ne, sql } from "drizzle-orm";
import type { BusinessAccess, BusinessAccessAdded } from "@guidesk/contracts";
import { businessAccess, type DbHandle } from "@guidesk/db";
import type { BusinessAccessRole } from "@guidesk/domain";
import { renderAccessInvitation, toEmailLocale } from "@guidesk/emails";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { OutboxService } from "../notifications/outbox.service.js";
import { accessView } from "./access-view.js";
import { AdminLogService } from "./admin-log.service.js";
import { BusinessesService, type StaffCaller } from "./businesses.service.js";
import { onlyRow } from "./rows.js";

/** Spec 045 FR-D03: like the team invitations (AC-SEC-008), on add and on resend. */
const EMAILS_PER_ADDRESS_PER_DAY = 5;
const EMAILS_PER_STAFF_PER_HOUR = 20;
const RESENDS_PER_ACCESS_PER_DAY = 3;
const DAY_SECONDS = 86_400;

type AccessRow = typeof businessAccess.$inferSelect;

/**
 * Provider panel accesses (spec 027 US4, research R12): one per email per business, as Dueño or
 * Caja. Pending until the first panel visit (spec 029), blocked while the business is out of the
 * network. «Quitar» marks an access removed, because validations and purchases name it; adding
 * the same email again reopens it as pending. Adding or reopening one emails the address the way
 * in (spec 045 US4); «Reenviar correo» sends it again while it is pending.
 */
@Injectable()
export class AccessesService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly businesses: BusinessesService,
    private readonly log: AdminLogService,
    private readonly outbox: OutboxService,
    private readonly rateLimit: RateLimitService,
    // The system handle: the recipient's saved language, which the staff member's RLS can't read.
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  async add(
    caller: StaffCaller,
    businessId: string,
    body: { email: string; role: BusinessAccessRole },
  ): Promise<BusinessAccessAdded> {
    const owner = await this.businesses.lock(businessId);
    // No exception inside the request's transaction: a taken email changes nothing, and a removed
    // one is reopened with the new role. The `business_access_reopen` trigger (migration 0052)
    // clears its old dates, so the next sign-in activates it and shows the welcome again.
    const [row] = await this.tx
      .insert(businessAccess)
      .values({ businessId, email: body.email, role: body.role, createdBy: caller.userId })
      .onConflictDoUpdate({
        target: [businessAccess.businessId, businessAccess.email],
        set: { status: "pending", removedAt: null, role: body.role, updatedAt: new Date() },
        setWhere: eq(businessAccess.status, "removed"),
      })
      .returning();
    if (!row) {
      throw new ApiProblem(409, "access_exists", "This email already has access to the business.");
    }
    // The admin log keeps ids and the role, never the email (spec 039): the access row has it.
    await this.log.record({
      staffUserId: caller.userId,
      action: "access.added",
      targetKind: "access",
      targetId: row.id,
      businessId,
      after: { role: row.role },
    });
    // A business out of the network sends nothing (its accesses are blocked); a limit stops only
    // the email, never the add (FR-D01, FR-D03).
    const emailSent = owner.status !== "out" && (await this.withinLimits(caller, row.email));
    if (emailSent) this.sendInvitation(owner.name, row);
    return { ...accessView(row, owner.status === "out"), emailSent };
  }

  /**
   * «Reenviar correo» (FR-D05): only while the access is pending and the business is in the
   * network. The answer is the same whether or not the address has a Guidesk account.
   */
  async resend(caller: StaffCaller, businessId: string, accessId: string): Promise<void> {
    const owner = await this.businesses.lock(businessId);
    // Any status, so a removed access is refused like an active one, not reported missing.
    const [row] = await this.tx
      .select()
      .from(businessAccess)
      .where(and(eq(businessAccess.id, accessId), eq(businessAccess.businessId, businessId)))
      .limit(1);
    if (!row) throw new ApiProblem(404, "not_found");
    if (row.status !== "pending" || owner.status === "out") {
      throw new ApiProblem(
        409,
        "access_not_pending",
        "Only a pending access gets the email again.",
      );
    }
    const resends = await this.rateLimit.consume(
      `access-email:resend:${row.id}`,
      RESENDS_PER_ACCESS_PER_DAY,
      DAY_SECONDS,
    );
    if (!resends.allowed || !(await this.withinLimits(caller, row.email))) {
      throw new ApiProblem(429, "rate_limited", "Too many emails to this access. Try again later.");
    }
    // Ids only, as for the other access actions (FR-D07): the access row has the address.
    await this.log.record({
      staffUserId: caller.userId,
      action: "access.email_resent",
      targetKind: "access",
      targetId: row.id,
      businessId,
    });
    this.sendInvitation(owner.name, row);
  }

  /**
   * Counts one email against the staff member's hour and the address's day, and says whether both
   * allow it. The address is hashed in the key, so the limit table never holds it.
   */
  private async withinLimits(caller: StaffCaller, email: string): Promise<boolean> {
    const staff = await this.rateLimit.consume(
      `access-email:staff:${caller.userId}`,
      EMAILS_PER_STAFF_PER_HOUR,
      3600,
    );
    if (!staff.allowed) return false;
    const recipient = createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
    const address = await this.rateLimit.consume(
      `access-email:recipient:${recipient}`,
      EMAILS_PER_ADDRESS_PER_DAY,
      DAY_SECONDS,
    );
    return address.allowed;
  }

  /**
   * Queues `network.access_invitation` once the request's transaction has committed, so a
   * rolled-back add sends nothing (FR-D01). The language is the address's account's, else
   * Spanish (FR-D02).
   */
  private sendInvitation(businessName: string, row: AccessRow): void {
    this.requestDb.afterCommit(async () => {
      const { rows } = await this.handle.db.execute<{ preferred_language: string | null }>(sql`
        SELECT preferred_language FROM "user" WHERE lower(email) = lower(${row.email}) LIMIT 1
      `);
      const locale = toEmailLocale(rows[0]?.preferred_language ?? null);
      const rendered = await renderAccessInvitation(locale, {
        businessName,
        role: row.role,
        signInUrl: `${this.config.PORTAL_URL}/${locale}/provider/sign-in`,
      });
      await this.outbox.enqueueEmail({
        to: row.email,
        ...rendered,
        template: "network.access_invitation",
      });
    });
  }

  async changeRole(
    caller: StaffCaller,
    businessId: string,
    accessId: string,
    role: BusinessAccessRole,
  ): Promise<BusinessAccess> {
    const owner = await this.businesses.lock(businessId);
    const current = await this.load(businessId, accessId);
    const row = onlyRow(
      await this.tx
        .update(businessAccess)
        .set({ role, updatedAt: new Date() })
        .where(eq(businessAccess.id, accessId))
        .returning(),
    );
    await this.log.record({
      staffUserId: caller.userId,
      action: "access.role_changed",
      targetKind: "access",
      targetId: accessId,
      businessId,
      before: { role: current.role },
      after: { role: row.role },
    });
    return accessView(row, owner.status === "out");
  }

  async remove(caller: StaffCaller, businessId: string, accessId: string): Promise<void> {
    await this.businesses.lock(businessId);
    const current = await this.load(businessId, accessId);
    const now = new Date();
    await this.tx
      .update(businessAccess)
      .set({ status: "removed", removedAt: now, updatedAt: now })
      .where(eq(businessAccess.id, accessId));
    await this.log.record({
      staffUserId: caller.userId,
      action: "access.removed",
      targetKind: "access",
      targetId: accessId,
      businessId,
      before: { role: current.role },
    });
  }

  private async load(businessId: string, accessId: string) {
    const [row] = await this.tx
      .select()
      .from(businessAccess)
      .where(
        and(
          eq(businessAccess.id, accessId),
          eq(businessAccess.businessId, businessId),
          ne(businessAccess.status, "removed"),
        ),
      )
      .limit(1);
    if (!row) throw new ApiProblem(404, "not_found");
    return row;
  }
}
