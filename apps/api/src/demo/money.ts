import { createHash } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  businessStatement,
  businessStatementLine,
  hostEarning,
  payout,
  payoutBatch,
  payoutDetails,
  payoutLine,
  purchase,
  type Database,
} from "@guidesk/db";
import {
  COSTA_RICA_TIME_ZONE,
  nextMonthOf,
  payoutHint,
  statementDueOn,
  statementLines,
  todayIn,
  zonedTimeToInstant,
} from "@guidesk/domain";
import { createDataKeyStore, type Vault } from "@guidesk/vault";
import type { DemoPurchaseHistory } from "./benefits-history.js";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Synthetic SINPE Móvil details. A demo payout never reaches a bank list (FR-018). */
const DEMO_PAYOUT_DETAILS = {
  method: "sinpe_movil" as const,
  number: "88880000",
  holderName: "Anfitrión Demo",
  holderId: "100000000",
};

function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** A demo statement's reference: visibly not a real or simulated invoice number. */
function demoReference(businessId: string, month: string): string {
  const digits = parseInt(
    createHash("sha256").update(`${businessId}|${month}`).digest("hex").slice(0, 8),
    16,
  );
  return `DEMO-${month.replace("-", "")}-${String(digits % 1_000_000).padStart(6, "0")}`;
}

/**
 * Spec 031b T019 (FR-009, research R9): each demo business's month as the monthly close would
 * issue it, with the status the purchases' states need: paid, sent or overdue. A statement an
 * earlier demo made gets this run's purchases as lines, and its totals are recomputed.
 */
export async function seedStatements(
  tx: Tx,
  input: { history: DemoPurchaseHistory; now: Date; staffUserId: string },
): Promise<void> {
  const { history, now } = input;
  const today = todayIn(COSTA_RICA_TIME_ZONE, now);
  const thisMonth = today.slice(0, 7);
  const groups = new Map<string, DemoPurchaseHistory["purchases"]>();
  for (const item of history.purchases) {
    if (item.month >= thisMonth) continue;
    const key = `${item.businessId}|${item.month}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  for (const [key, items] of groups) {
    const [businessId, month] = key.split("|") as [string, string];
    const commissions = await tx
      .select({
        id: purchase.id,
        totalCrc: purchase.totalCrc,
        commissionCrc: sql<number>`${purchase.guideskCommissionCrc} + ${purchase.hostCommissionCrc}`,
      })
      .from(purchase)
      .where(
        inArray(
          purchase.id,
          items.map((item) => item.id),
        ),
      );
    const draft = statementLines(
      month,
      commissions.map((row) => ({
        purchaseId: row.id,
        madeMonth: month,
        totalCrc: row.totalCrc,
        commissionCrc: Number(row.commissionCrc),
        live: true,
        billedCrc: 0,
        hasLine: false,
      })),
      [],
    );
    const [found] = await tx
      .select({ id: businessStatement.id })
      .from(businessStatement)
      .where(and(eq(businessStatement.businessId, businessId), eq(businessStatement.month, month)))
      .for("update");
    let statementId = found?.id;
    if (statementId) {
      await tx
        .update(businessStatement)
        .set({
          purchasesCount: sql`${businessStatement.purchasesCount} + ${draft.purchasesCount}`,
          salesCrc: sql`${businessStatement.salesCrc} + ${draft.salesCrc}`,
          commissionCrc: sql`${businessStatement.commissionCrc} + ${draft.commissionCrc}`,
          totalCrc: sql`${businessStatement.totalCrc} + ${draft.commissionCrc}`,
        })
        .where(eq(businessStatement.id, statementId));
    } else {
      const status = history.statements.get(key) ?? "paid";
      const dueOn = statementDueOn(month);
      const issuedAt = new Date(
        Math.min(
          zonedTimeToInstant(`${nextMonthOf(month)}-01`, "06:00", COSTA_RICA_TIME_ZONE).getTime(),
          now.getTime(),
        ),
      );
      const issuedOn = todayIn(COSTA_RICA_TIME_ZONE, issuedAt);
      // Paid a few days before it is due, never after today nor before it was issued.
      const due = shiftDay(dueOn, -3);
      const earliest = due < today ? due : today;
      const paidOn = earliest < issuedOn ? issuedOn : earliest;
      const [row] = await tx
        .insert(businessStatement)
        .values({
          businessId,
          month,
          purchasesCount: draft.purchasesCount,
          salesCrc: draft.salesCrc,
          commissionCrc: draft.commissionCrc,
          creditsCrc: draft.creditsCrc,
          totalCrc: draft.totalCrc,
          invoiceReference: demoReference(businessId, month),
          status,
          dueOn,
          issuedAt,
          paidOn: status === "paid" ? paidOn : null,
          paidMethod: status === "paid" ? "transfer" : null,
          paidBy: status === "paid" ? input.staffUserId : null,
        })
        .returning({ id: businessStatement.id });
      statementId = row!.id;
    }
    await tx.insert(businessStatementLine).values(
      draft.lines.map((line) => ({
        statementId: statementId!,
        kind: line.kind,
        amountCrc: line.amountCrc,
        purchaseId: line.kind === "purchase" || line.kind === "adjustment" ? line.purchaseId : null,
      })),
    );
  }
}

/**
 * Spec 031b T019 (FR-009): the workspace's synthetic SINPE Móvil details, sealed by the vault like
 * a host's (their trigger records the change), and one paid payout of the `paid` shares in a
 * closed demo batch dated the last payout day. No pending batch: only one may exist, and it is
 * the real payout run's.
 */
export async function seedPaidPayout(
  tx: Tx,
  vault: Vault,
  input: {
    workspaceId: string;
    history: DemoPurchaseHistory;
    ownerId: string;
    staffUserId: string;
  },
): Promise<void> {
  const { workspaceId, history } = input;
  const sealed = await vault.encrypt(
    createDataKeyStore(tx),
    { workspaceId, table: "payout_details", column: "details_ciphertext", rowId: workspaceId },
    JSON.stringify({
      number: DEMO_PAYOUT_DETAILS.number,
      holderName: DEMO_PAYOUT_DETAILS.holderName,
      holderId: DEMO_PAYOUT_DETAILS.holderId,
    }),
  );
  const hint = payoutHint(DEMO_PAYOUT_DETAILS.method, DEMO_PAYOUT_DETAILS.number);
  await tx.insert(payoutDetails).values({
    workspaceId,
    method: DEMO_PAYOUT_DETAILS.method,
    detailsCiphertext: sealed.ciphertext,
    dataKeyId: sealed.dataKeyId,
    hint,
    changedBy: input.ownerId,
  });

  const paidIds = history.purchases.filter((item) => item.state === "paid").map((item) => item.id);
  if (paidIds.length === 0) return;
  const earnings = await tx
    .select({ id: hostEarning.id, amountCrc: hostEarning.amountCrc })
    .from(hostEarning)
    .where(and(inArray(hostEarning.purchaseId, paidIds), eq(hostEarning.workspaceId, workspaceId)));
  const amountCrc = earnings.reduce((sum, row) => sum + row.amountCrc, 0);
  if (amountCrc <= 0) return;
  const paidOn = history.paidPayoutOn;
  const closedAt = zonedTimeToInstant(paidOn, "16:00", COSTA_RICA_TIME_ZONE);
  const [batch] = await tx
    .insert(payoutBatch)
    .values({
      payoutOn: paidOn,
      status: "closed",
      createdBy: input.staffUserId,
      createdAt: zonedTimeToInstant(shiftDay(paidOn, -1), "09:00", COSTA_RICA_TIME_ZONE),
      exportCount: 1,
      lastExportedAt: zonedTimeToInstant(paidOn, "10:00", COSTA_RICA_TIME_ZONE),
      closedAt,
      demo: true,
    })
    .returning({ id: payoutBatch.id });
  const [row] = await tx
    .insert(payout)
    .values({
      batchId: batch!.id,
      workspaceId,
      amountCrc,
      status: "paid",
      detailsHint: hint,
      paidOn,
      paidBy: input.staffUserId,
      demo: true,
    })
    .returning({ id: payout.id });
  await tx.insert(payoutLine).values(
    earnings.map((earning) => ({
      payoutId: row!.id,
      hostEarningId: earning.id,
      amountCrc: earning.amountCrc,
    })),
  );
}
