import { createHash } from "node:crypto";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import {
  adminAction,
  businessStatement,
  businessStatementLine,
  hostEarning,
  payout,
  payoutBatch,
  payoutDetails,
  payoutLine,
  purchase,
  redemption,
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
import {
  statementPlanOf,
  type SeedPurchase,
  type SeedPurchaseHistory,
} from "./benefits-history.js";
import type { SeedNetwork } from "./network.js";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Synthetic SINPE Móvil details. A seed payout never reaches a bank list (FR-018). */
const SEED_PAYOUT_DETAILS = {
  method: "sinpe_movil" as const,
  number: "88880000",
  holderName: "Anfitrión de Prueba",
  holderId: "100000000",
};

function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** A seed statement's reference: visibly not a real or simulated invoice number. */
function seedReference(businessId: string, month: string): string {
  const digits = parseInt(
    createHash("sha256").update(`${businessId}|${month}`).digest("hex").slice(0, 8),
    16,
  );
  return `PRUEBA-${month.replace("-", "")}-${String(digits % 1_000_000).padStart(6, "0")}`;
}

/** The collections tick runs at minute 15 of every hour (`COLLECTIONS_TICK_CRON`). */
const TICK_TIME = "00:15";
/** Its second reminder goes out from this many days after the due date (the 15th). */
const SECOND_REMINDER_AFTER_DAYS = 5;
const HOUR_MS = 3_600_000;

/**
 * Review finding 2: an unpaid statement as the worker's hourly collections tick leaves it at `now`.
 * Its first tick after the due day makes it overdue with the first reminder; the first tick from
 * five days after the due day, at least a day later, stamps the second. Before that it is sent.
 */
export function collectionStateAt(
  dueOn: string,
  now: Date,
): { status: "sent" | "overdue"; reminder1At: Date | null; reminder2At: Date | null } {
  const first = zonedTimeToInstant(shiftDay(dueOn, 1), TICK_TIME, COSTA_RICA_TIME_ZONE);
  if (first.getTime() > now.getTime()) {
    return { status: "sent", reminder1At: null, reminder2At: null };
  }
  const second = new Date(
    Math.max(
      first.getTime() + 24 * HOUR_MS,
      zonedTimeToInstant(
        shiftDay(dueOn, SECOND_REMINDER_AFTER_DAYS),
        TICK_TIME,
        COSTA_RICA_TIME_ZONE,
      ).getTime(),
    ),
  );
  return {
    status: "overdue",
    reminder1At: first,
    reminder2At: second.getTime() <= now.getTime() ? second : null,
  };
}

/** Staff's call to the business email's business two days after its second reminder (drawing 06). */
const CALL_NOTE = "Dice que paga esta semana por transferencia.";

/**
 * Spec 031b T019 (FR-009, research R9) and review findings 2 and 23: each seed business's month
 * as the monthly close issues it, from every seeded purchase (the host's and the synthetic
 * accounts') and last month's redemptions, in the state its plan gives (`statementPlanOf`): paid,
 * unpaid (sent, or overdue with the collections tick's reminders, `collectionStateAt`), or a
 * credit, which Guidesk owes the shop. Staff called the business email's business once it had
 * both reminders.
 */
export async function seedStatements(
  tx: Tx,
  input: {
    purchases: readonly SeedPurchase[];
    network: SeedNetwork;
    now: Date;
    staffUserId: string;
  },
): Promise<void> {
  const { network, now } = input;
  const today = todayIn(COSTA_RICA_TIME_ZONE, now);
  const thisMonth = today.slice(0, 7);
  const monthStart = zonedTimeToInstant(`${thisMonth}-01`, "00:00", COSTA_RICA_TIME_ZONE);
  const groups = new Map<
    string,
    { purchases: SeedPurchase[]; redemptions: { id: string; costCrc: number }[] }
  >();
  const groupOf = (businessId: string, month: string) => {
    const key = `${businessId}|${month}`;
    const group = groups.get(key) ?? { purchases: [], redemptions: [] };
    groups.set(key, group);
    return group;
  };
  for (const item of input.purchases) {
    if (item.month >= thisMonth) continue;
    groupOf(item.businessId, item.month).purchases.push(item);
  }
  // Redemptions before this month: the credit month's (today's is next month's statement).
  const redeemed = await tx
    .select({
      id: redemption.id,
      businessId: redemption.businessId,
      costCrc: redemption.costCrc,
      createdAt: redemption.createdAt,
    })
    .from(redemption)
    .where(
      and(
        inArray(
          redemption.businessId,
          network.businesses.map((item) => item.id),
        ),
        lt(redemption.createdAt, monthStart),
      ),
    );
  for (const row of redeemed) {
    const month = todayIn(COSTA_RICA_TIME_ZONE, row.createdAt).slice(0, 7);
    groupOf(row.businessId, month).redemptions.push({ id: row.id, costCrc: row.costCrc });
  }

  for (const [key, group] of groups) {
    const [businessId, month] = key.split("|") as [string, string];
    const seller = network.businesses.find((item) => item.id === businessId)!;
    const commissions =
      group.purchases.length === 0
        ? []
        : await tx
            .select({
              id: purchase.id,
              totalCrc: purchase.totalCrc,
              commissionCrc: sql<number>`${purchase.guideskCommissionCrc} + ${purchase.hostCommissionCrc}`,
            })
            .from(purchase)
            .where(
              inArray(
                purchase.id,
                group.purchases.map((item) => item.id),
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
      group.redemptions.map((row) => ({ redemptionId: row.id, costCrc: row.costCrc })),
    );
    if (draft.lines.length === 0) continue;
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
    const plan = statementPlanOf(seller, month, today) ?? "paid";
    // A zero month is paid when issued (`none`); a credit waits for Guidesk to pay the shop.
    const zero = draft.totalCrc === 0;
    const unpaid = !zero && (draft.totalCrc < 0 || plan !== "paid");
    const collection =
      unpaid && draft.totalCrc > 0
        ? collectionStateAt(dueOn, now)
        : { status: "sent" as const, reminder1At: null, reminder2At: null };
    const called =
      seller.owned && collection.reminder2At
        ? new Date(
            Math.min(
              collection.reminder2At.getTime() + 2 * 24 * HOUR_MS + 10 * HOUR_MS,
              now.getTime() - HOUR_MS,
            ),
          )
        : null;
    const call = called && called > collection.reminder2At! ? called : null;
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
        invoiceReference: seedReference(businessId, month),
        status: unpaid ? collection.status : "paid",
        dueOn,
        issuedAt,
        paidOn: unpaid ? null : paidOn,
        paidMethod: unpaid ? null : zero ? "none" : seller.paidBy,
        paidBy: unpaid ? null : input.staffUserId,
        reminder1At: collection.reminder1At,
        reminder2At: collection.reminder2At,
        calledAt: call,
        calledBy: call ? input.staffUserId : null,
        callNote: call ? CALL_NOTE : null,
      })
      .returning({ id: businessStatement.id });
    await tx.insert(businessStatementLine).values(
      draft.lines.map((line) => ({
        statementId: row!.id,
        kind: line.kind,
        amountCrc: line.amountCrc,
        purchaseId: line.kind === "purchase" || line.kind === "adjustment" ? line.purchaseId : null,
        redemptionId: line.kind === "credit" ? line.redemptionId : null,
      })),
    );
    if (call) {
      await tx.insert(adminAction).values({
        staffUserId: input.staffUserId,
        action: "statement.called",
        targetKind: "statement",
        targetId: row!.id,
        businessId,
        before: { callNote: null },
        after: { callNote: CALL_NOTE },
        createdAt: call,
      });
    }
  }
}

/**
 * Spec 031b T019 (FR-009): the workspace's synthetic SINPE Móvil details, sealed by the vault like
 * a host's (their trigger records the change), and one paid payout of the `paid` shares in a
 * closed seed batch dated the last payout day. No pending batch: only one may exist, and it is
 * the real payout run's.
 */
export async function seedPaidPayout(
  tx: Tx,
  vault: Vault,
  input: {
    workspaceId: string;
    history: SeedPurchaseHistory;
    ownerId: string;
    staffUserId: string;
  },
): Promise<void> {
  const { workspaceId, history } = input;
  const sealed = await vault.encrypt(
    createDataKeyStore(tx),
    { workspaceId, table: "payout_details", column: "details_ciphertext", rowId: workspaceId },
    JSON.stringify({
      number: SEED_PAYOUT_DETAILS.number,
      holderName: SEED_PAYOUT_DETAILS.holderName,
      holderId: SEED_PAYOUT_DETAILS.holderId,
    }),
  );
  const hint = payoutHint(SEED_PAYOUT_DETAILS.method, SEED_PAYOUT_DETAILS.number);
  await tx.insert(payoutDetails).values({
    workspaceId,
    method: SEED_PAYOUT_DETAILS.method,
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
