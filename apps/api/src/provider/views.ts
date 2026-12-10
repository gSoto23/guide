import type { ProviderPurchaseView } from "@guidesk/contracts";
import type { invoicePhoto, purchase } from "@guidesk/db";
import { correctableUntil, guestPaysCrc } from "@guidesk/domain";

type PurchaseRow = typeof purchase.$inferSelect;
type PhotoStatus = (typeof invoicePhoto.$inferSelect)["status"];

/** Points a purchase gives: 1 per ₡1 000 (FR-019); none once cancelled. */
export function purchasePoints(row: Pick<PurchaseRow, "totalCrc" | "cancelledAt">): number {
  return row.cancelledAt ? 0 : Math.floor(row.totalCrc / 1000);
}

/**
 * A purchase as the panel shows it (contracts/provider-api.md). The correction window shows only
 * to whoever may still correct it: the access that registered it, or a Dueño (FR-020).
 */
export function purchaseView(
  row: PurchaseRow,
  photoStatus: PhotoStatus | null,
  caller: { accessId: string; role: "owner" | "cashier" },
  now: Date = new Date(),
): ProviderPurchaseView {
  const mayCorrect = caller.role === "owner" || row.registeredBy === caller.accessId;
  const until = correctableUntil(row.receivedAt);
  return {
    purchaseId: row.id,
    validationId: row.validationId,
    code: row.code,
    totalCrc: row.totalCrc,
    guestPaysCrc: guestPaysCrc(row.totalCrc, row.guestDiscountBp),
    points: purchasePoints(row),
    commissionCrc: row.guideskCommissionCrc + row.hostCommissionCrc,
    deviceTime: row.deviceTime.toISOString(),
    receivedAt: row.receivedAt.toISOString(),
    correctableUntil:
      mayCorrect && !row.cancelledAt && until.getTime() > now.getTime()
        ? until.toISOString()
        : null,
    cancelled: row.cancelledAt !== null,
    hasInvoice: photoStatus === "ready",
    registeredByMe: row.registeredBy === caller.accessId,
  };
}
