import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type {
  AuditPurchaseDetail,
  AuditRedemptionDetail,
  PurchaseCancellationInput,
  PurchaseCorrectionInput,
} from "@guidesk/contracts";
import {
  businessOwnerAddresses,
  purchaseStaffChange,
  redemptionReversal,
  type DbHandle,
} from "@guidesk/db";
import { formatColones, maskBenefitCode } from "@guidesk/domain";
import {
  renderPurchaseCancelled,
  renderPurchaseCorrected,
  renderRedemptionReversed,
  toEmailLocale,
  type EmailLocale,
  type Rendered,
} from "@guidesk/emails";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { OutboxService } from "../notifications/outbox.service.js";
import { AdminLogService } from "./admin-log.service.js";
import { iso, madeAtLabel, staffNames } from "./audit-reads.js";
import type { StaffCaller } from "./businesses.service.js";
import { PurchasesAuditService } from "./purchases-audit.service.js";
import { RedemptionsAuditService } from "./redemptions-audit.service.js";

type StaffChangeTemplate =
  "network.purchase_corrected" | "network.purchase_cancelled" | "network.redemption_reversed";

type PurchaseBefore = {
  id: string;
  business_id: string;
  business_name: string;
  code: string;
  total_crc: number;
  commission_crc: number;
  device_time: Date | string;
  cancelled_at: Date | string | null;
};

/** The database's refusals of a staff change (migration 0065, research R1). */
function translateChangeError(error: unknown, currentTotal: () => Promise<number>): Promise<never> {
  const cause = (error as { cause?: { code?: string; message?: string } }).cause;
  if (cause?.code === "23514") {
    switch (cause.message) {
      case "not_found":
        throw new ApiProblem(404, "not_found");
      case "purchase_cancelled":
        throw new ApiProblem(409, "purchase_cancelled");
      case "same_total":
        throw new ApiProblem(422, "same_total");
      case "total_changed":
        return currentTotal().then((totalCrc) => {
          throw new ApiProblem(409, "total_changed", undefined, { details: { totalCrc } });
        });
    }
  }
  throw error;
}

function pointsLabel(locale: EmailLocale, points: number): string {
  const count = new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CR").format(points);
  if (locale === "en") return `${count} ${points === 1 ? "point" : "points"}`;
  return `${count} ${points === 1 ? "punto" : "puntos"}`;
}

/**
 * Staff's money writes in A4 (spec 033b): «Corregir monto», «Anular compra» and «Revertir canje».
 * Each inserts one append-only row whose triggers apply it (research R1, R4), writes one admin log
 * entry in the same transaction (FR-012), and after commit emails the business's active owners
 * (FR-013). The step-up is the controller's (FR-011).
 */
@Injectable()
export class StaffChangesService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly log: AdminLogService,
    private readonly outbox: OutboxService,
    private readonly purchases: PurchasesAuditService,
    private readonly redemptions: RedemptionsAuditService,
    // The system handle (T-02): staff names and the owners' addresses, as in PurchasesAuditService,
    // and one purchase's current total after its refused change ended the request's transaction.
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /** `POST v1/admin/purchases/:id/correct` (FR-001, FR-003, FR-004). */
  async correct(
    caller: StaffCaller,
    purchaseId: string,
    input: PurchaseCorrectionInput,
  ): Promise<AuditPurchaseDetail> {
    const before = await this.purchaseBefore(purchaseId);
    await this.insertChange(purchaseId, {
      kind: "correction",
      totalBefore: input.expectedTotalCrc,
      totalAfter: input.totalCrc,
      reason: input.reason,
      changedBy: caller.userId,
    });
    await this.log.record({
      staffUserId: caller.userId,
      action: "purchase.corrected",
      targetKind: "purchase",
      targetId: purchaseId,
      businessId: before.business_id,
      before: { totalCrc: before.total_crc, commissionCrc: before.commission_crc },
      after: { totalCrc: input.totalCrc, reason: input.reason },
    });
    this.notify(before.business_id, "network.purchase_corrected", (locale, contactEmail) =>
      renderPurchaseCorrected(locale, {
        businessName: before.business_name,
        madeAt: madeAtLabel(locale, before.device_time),
        maskedCode: maskBenefitCode(before.code),
        from: formatColones(before.total_crc, locale),
        to: formatColones(input.totalCrc, locale),
        reason: input.reason,
        contactEmail,
      }),
    );
    return this.purchases.detail(purchaseId);
  }

  /** `POST v1/admin/purchases/:id/cancel` (FR-002, FR-004). */
  async cancel(
    caller: StaffCaller,
    purchaseId: string,
    input: PurchaseCancellationInput,
  ): Promise<AuditPurchaseDetail> {
    const before = await this.purchaseBefore(purchaseId);
    await this.insertChange(purchaseId, {
      kind: "cancellation",
      totalBefore: input.expectedTotalCrc,
      totalAfter: null,
      reason: input.reason,
      changedBy: caller.userId,
    });
    await this.log.record({
      staffUserId: caller.userId,
      action: "purchase.cancelled",
      targetKind: "purchase",
      targetId: purchaseId,
      businessId: before.business_id,
      before: { cancelled: false, totalCrc: before.total_crc },
      after: { cancelled: true, reason: input.reason },
    });
    this.notify(before.business_id, "network.purchase_cancelled", (locale, contactEmail) =>
      renderPurchaseCancelled(locale, {
        businessName: before.business_name,
        madeAt: madeAtLabel(locale, before.device_time),
        maskedCode: maskBenefitCode(before.code),
        amount: formatColones(before.total_crc, locale),
        reason: input.reason,
        contactEmail,
      }),
    );
    return this.purchases.detail(purchaseId);
  }

  /** `POST v1/admin/redemptions/:id/reverse` (FR-007 to FR-010). */
  async reverse(
    caller: StaffCaller,
    redemptionId: string,
    reason: string,
  ): Promise<AuditRedemptionDetail> {
    const before = await this.redemptions.record(redemptionId);
    if (before.reversed_at)
      throw await this.alreadyReversed(before.reversed_by, before.reversed_at);
    const inserted = await this.tx
      .insert(redemptionReversal)
      .values({ redemptionId, reason, reversedBy: caller.userId })
      .onConflictDoNothing()
      .returning({ redemptionId: redemptionReversal.redemptionId });
    if (inserted.length === 0) {
      // Another staff member reversed it between the read and the write (AC-SEC-003).
      const current = await this.redemptions.record(redemptionId);
      throw await this.alreadyReversed(current.reversed_by, current.reversed_at);
    }
    await this.log.record({
      staffUserId: caller.userId,
      action: "redemption.reversed",
      targetKind: "redemption",
      targetId: redemptionId,
      businessId: before.business_id,
      before: { reversed: false, points: Number(before.points) },
      after: { reversed: true, reason },
    });
    const detail = await this.redemptions.detail(redemptionId);
    const items = detail.items.map((item) => item.name).join(", ");
    this.notify(before.business_id, "network.redemption_reversed", (locale, contactEmail) =>
      renderRedemptionReversed(locale, {
        businessName: before.business_name,
        madeAt: madeAtLabel(locale, before.created_at),
        maskedCode: maskBenefitCode(before.code),
        items,
        points: pointsLabel(locale, Number(before.points)),
        reason,
        contactEmail,
      }),
    );
    return detail;
  }

  private async purchaseBefore(purchaseId: string): Promise<PurchaseBefore> {
    const { rows } = await this.tx.execute<PurchaseBefore>(sql`
      SELECT p.id, p.business_id, b.name AS business_name, p.code, p.total_crc,
             (p.guidesk_commission_crc + p.host_commission_crc)::integer AS commission_crc,
             p.device_time, p.cancelled_at
        FROM purchase p JOIN business b ON b.id = p.business_id
       WHERE p.id = ${purchaseId}
    `);
    const row = rows[0];
    if (!row) throw new ApiProblem(404, "not_found");
    if (row.cancelled_at) throw new ApiProblem(409, "purchase_cancelled");
    return row;
  }

  private async insertChange(
    purchaseId: string,
    change: {
      kind: "correction" | "cancellation";
      totalBefore: number;
      totalAfter: number | null;
      reason: string;
      changedBy: string;
    },
  ): Promise<void> {
    await this.tx
      .insert(purchaseStaffChange)
      .values({ purchaseId, ...change })
      .catch((error: unknown) =>
        translateChangeError(error, async () => {
          // The failed insert ended the transaction; the current total is read outside it.
          const { rows } = await this.handle.db.execute<{ total_crc: number }>(
            sql`SELECT total_crc FROM purchase WHERE id = ${purchaseId}`,
          );
          return Number(rows[0]?.total_crc ?? 0);
        }),
      );
  }

  private async alreadyReversed(by: string | null, at: Date | string | null): Promise<ApiProblem> {
    const names = await staffNames(this.handle.db, [by]);
    return new ApiProblem(409, "already_reversed", undefined, {
      details: { by: by ? (names.get(by) ?? null) : null, at: at ? iso(at) : null },
    });
  }

  /** One email per active owner, in their language, once the change has committed (FR-013). */
  private notify(
    businessId: string,
    template: StaffChangeTemplate,
    render: (locale: EmailLocale, contactEmail: string | null) => Promise<Rendered>,
  ): void {
    this.requestDb.afterCommit(async () => {
      const owners = (await businessOwnerAddresses(this.handle.db, [businessId])).get(businessId);
      for (const owner of owners ?? []) {
        const locale = toEmailLocale(owner.preferredLanguage);
        const rendered = await render(locale, this.config.PLAN_CONTACT_EMAIL ?? null);
        await this.outbox.enqueueEmail({ to: owner.email, ...rendered, template });
      }
    });
  }
}
