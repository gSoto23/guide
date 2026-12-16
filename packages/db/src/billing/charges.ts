import { eq, sql } from "drizzle-orm";
import {
  assertSafeMetadata,
  BILLING_CURRENCY,
  chargeAfterDecline,
  orderNumber,
  type AttemptCause,
  type AttemptResult,
  type ChargeState,
} from "@guidesk/domain";
import type { Database } from "../client.js";
import type { Transaction } from "../rls.js";
import { planCharge, planChargeAttempt, planChargeLine } from "../schema/billing.js";
import { securityEvent } from "../security-event.js";
import { cardOnFile, type CardOnFile } from "./cards.js";
import { accountMonthBill } from "./days.js";

/**
 * The plans' monthly charges (spec 034b US3 and US4, research R6 and R7): one per account and month,
 * each try stored with its order number before the gateway hears of it, and every move written with
 * its security event in one transaction. System privileges only: the worker, and the API after its
 * staff guards. The caller sends the emails in the same transaction.
 */

/** Accounts that had a paid day by the end of `month` and have no charge for it yet. */
export async function accountsToCharge(db: Database, month: string): Promise<string[]> {
  const { rows } = await db.execute<{ id: string }>(sql`
    SELECT w.id FROM workspace w
     WHERE NOT w.demo
       AND EXISTS (SELECT 1 FROM property_plan_change d
                    WHERE d.workspace_id = w.id AND d.plan <> 'free'
                      AND d.day < (${`${month}-01`}::date + interval '1 month'))
       AND NOT EXISTS (SELECT 1 FROM plan_charge c
                        WHERE c.workspace_id = w.id AND c.month = ${month})
     ORDER BY w.id`);
  return rows.map((row) => row.id);
}

/**
 * Creates an account's charge for a month that ended, with its lines (FR-013). False when it exists
 * already or the total is 0.
 */
export async function createMonthCharge(
  db: Database,
  workspaceId: string,
  month: string,
  today: string,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const bill = await accountMonthBill(tx, workspaceId, month);
    if (bill.totalCents <= 0) return false;
    const [charge] = await tx
      .insert(planCharge)
      .values({
        workspaceId,
        month,
        currency: BILLING_CURRENCY,
        totalCents: bill.totalCents,
        nextAttemptOn: today,
      })
      .onConflictDoNothing()
      .returning({ id: planCharge.id });
    if (!charge) return false;
    const { rows: houses } = await tx.execute<{ id: string; name: string }>(
      sql`SELECT id, name FROM property WHERE workspace_id = ${workspaceId}`,
    );
    const names = new Map(houses.map((house) => [house.id, house.name]));
    await tx.insert(planChargeLine).values(
      bill.lines.map((line) => ({
        chargeId: charge.id,
        // A house purged since it was removed left no name.
        propertyName: names.get(line.propertyId) ?? "",
        ...line,
      })),
    );
    return true;
  });
}

/**
 * The charges a run must look at: every try without an answer, and, while charging is on, what is due
 * by the calendar (only when `calendar`) and unpaid months whose account has a card they never tried.
 */
export async function chargesToRun(
  db: Database,
  input: { today: string; firstMonth: string | null; calendar: boolean },
): Promise<string[]> {
  const { rows } = await db.execute<{ id: string }>(sql`
    SELECT c.id FROM plan_charge c LEFT JOIN workspace w ON w.id = c.workspace_id
     WHERE c.status = 'sent'
        OR (NOT w.demo AND c.month >= ${input.firstMonth}::text AND (
             (${input.calendar}::boolean AND c.status IN ('scheduled', 'declined')
               AND c.next_attempt_on <= ${input.today}::date)
             OR (c.status IN ('declined', 'failed') AND EXISTS (
               SELECT 1 FROM plan_card k
                WHERE k.workspace_id = c.workspace_id AND k.removed_at IS NULL
                  AND k.id IS DISTINCT FROM (
                    SELECT a.card_id FROM plan_charge_attempt a
                     WHERE a.charge_id = c.id ORDER BY a.number DESC LIMIT 1)))))
     ORDER BY c.month, c.id`);
  return rows.map((row) => row.id);
}

export interface ChargeAttempt {
  id: string;
  number: number;
  cause: AttemptCause;
  orderNumber: string | null;
  cardId: string | null;
  /** Null while the gateway has not confirmed how it ended. */
  result: AttemptResult | null;
  previousStatus: ChargeState;
  previousNextOn: string | null;
  sentAt: Date;
}

export interface ChargeWithAttempts {
  id: string;
  workspaceId: string | null;
  month: string;
  totalCents: number;
  currency: string;
  status: ChargeState;
  firstAttemptOn: string | null;
  nextAttemptOn: string | null;
  demo: boolean;
  accountName: string;
  /** Oldest first. */
  attempts: ChargeAttempt[];
  card: CardOnFile | null;
}

/** A charge with its tries and the account's card now; `lock` holds it until the transaction ends. */
export async function chargeWithAttempts(
  db: Database | Transaction,
  chargeId: string,
  lock = false,
): Promise<ChargeWithAttempts | null> {
  const query = db.select().from(planCharge).where(eq(planCharge.id, chargeId));
  const [charge] = await (lock ? query.for("update") : query);
  if (!charge) return null;
  const attempts = await db
    .select()
    .from(planChargeAttempt)
    .where(eq(planChargeAttempt.chargeId, chargeId))
    .orderBy(planChargeAttempt.number);
  const account = charge.workspaceId
    ? (
        await db.execute<{ name: string; demo: boolean }>(
          sql`SELECT name, demo FROM workspace WHERE id = ${charge.workspaceId}`,
        )
      ).rows[0]
    : undefined;
  return {
    id: charge.id,
    workspaceId: charge.workspaceId,
    month: charge.month,
    totalCents: charge.totalCents,
    currency: charge.currency,
    status: charge.status,
    firstAttemptOn: charge.firstAttemptOn,
    nextAttemptOn: charge.nextAttemptOn,
    demo: account?.demo ?? false,
    accountName: account?.name ?? "",
    attempts,
    card: charge.workspaceId ? await cardOnFile(db, charge.workspaceId) : null,
  };
}

/** A charge's move, for the email and the log. */
export interface ChargeMove {
  to: ChargeState;
  cause: AttemptCause;
  nextAttemptOn: string | null;
  receiptReference: string | null;
}

interface Moment {
  now: Date;
  /** The Costa Rica day of `now`. */
  today: string;
}

/**
 * Stores a new try with its order number, before the call (FR-014). The charge must be locked, with
 * no try waiting. With no card the try ends at once (B2).
 */
export async function openAttempt(
  tx: Transaction,
  charge: ChargeWithAttempts,
  cause: AttemptCause,
  at: Moment,
): Promise<{ attempt: ChargeAttempt; move: ChargeMove | null }> {
  const number = (charge.attempts.at(-1)?.number ?? 0) + 1;
  const automatic = cause === "scheduled" || cause === "retry";
  const firstAttemptOn = charge.firstAttemptOn ?? (automatic ? at.today : null);
  const [attempt] = await tx
    .insert(planChargeAttempt)
    .values({
      chargeId: charge.id,
      number,
      cause,
      orderNumber: charge.card ? orderNumber(charge.month, charge.id, number) : null,
      cardId: charge.card?.id ?? null,
      previousStatus: charge.status,
      previousNextOn: charge.nextAttemptOn,
      sentAt: at.now,
      ...(charge.card ? {} : { result: "no_card" as const, confirmedAt: at.now }),
    })
    .returning();
  const opened = { ...charge, firstAttemptOn, attempts: [...charge.attempts, attempt!] };
  if (!charge.card) return { attempt: attempt!, move: await decline(tx, opened, attempt!, at) };
  await tx
    .update(planCharge)
    .set({ status: "sent", firstAttemptOn, nextAttemptOn: null, updatedAt: at.now })
    .where(eq(planCharge.id, charge.id));
  await recordMove(tx, charge, "sent", cause);
  return { attempt: attempt!, move: null };
}

/**
 * Sends a try again with the card on file now: the gateway never got its order (research R6). With no
 * card left, the try ends as one without a card.
 */
export async function reuseAttempt(
  tx: Transaction,
  charge: ChargeWithAttempts,
  attempt: ChargeAttempt,
  at: Moment,
): Promise<ChargeMove | null> {
  if (charge.card) {
    await tx
      .update(planChargeAttempt)
      .set({ cardId: charge.card.id, checkedAt: at.now })
      .where(eq(planChargeAttempt.id, attempt.id));
    return null;
  }
  return closeAttempt(tx, charge, attempt, { result: "no_card" }, at);
}

export type AttemptAnswer =
  | { result: "paid"; reference: string }
  | { result: "declined"; code: string | null }
  | { result: "no_card" };

/** Writes how a try ended and moves its charge (FR-015, FR-016). The charge must be locked. */
export async function closeAttempt(
  tx: Transaction,
  charge: ChargeWithAttempts,
  attempt: ChargeAttempt,
  answer: AttemptAnswer,
  at: Moment,
): Promise<ChargeMove> {
  await tx
    .update(planChargeAttempt)
    .set({
      result: answer.result,
      checkedAt: at.now,
      confirmedAt: at.now,
      ...(answer.result === "paid" ? { gatewayReference: answer.reference } : {}),
      ...(answer.result === "declined" ? { declineCode: answer.code?.slice(0, 20) ?? null } : {}),
    })
    .where(eq(planChargeAttempt.id, attempt.id));
  if (answer.result !== "paid") return decline(tx, charge, attempt, at);
  // The electronic invoice's number comes with OQ-01; until then the order number stands for it.
  const receiptReference = `SIM-${attempt.orderNumber}`;
  await tx.execute(sql`
    UPDATE plan_charge SET status = 'paid', next_attempt_on = NULL, paid_at = ${at.now},
      resolved_on = ${at.today}, receipt_reference = ${receiptReference}, updated_at = ${at.now},
      card_brand = (SELECT k.brand FROM plan_card k WHERE k.id = ${attempt.cardId}),
      card_last4 = (SELECT k.last4 FROM plan_card k WHERE k.id = ${attempt.cardId})
     WHERE id = ${charge.id}`);
  await recordMove(tx, charge, "paid", attempt.cause);
  return { to: "paid", cause: attempt.cause, nextAttemptOn: null, receiptReference };
}

async function decline(
  tx: Transaction,
  charge: ChargeWithAttempts,
  attempt: ChargeAttempt,
  at: Moment,
): Promise<ChargeMove> {
  const step = chargeAfterDecline({
    cause: attempt.cause,
    automaticAttempts: charge.attempts.filter(
      (one) => one.cause === "scheduled" || one.cause === "retry",
    ).length,
    firstAttemptOn: charge.firstAttemptOn ?? at.today,
    today: at.today,
    before: { status: attempt.previousStatus, nextAttemptOn: attempt.previousNextOn },
  });
  await tx
    .update(planCharge)
    .set({
      ...step,
      firstAttemptOn: charge.firstAttemptOn,
      // The days from here on are not billed until the month is paid or waived (B3).
      ...(step.status === "failed"
        ? { failedOn: sql`coalesce(${planCharge.failedOn}, ${at.today}::date)` }
        : {}),
      updatedAt: at.now,
    })
    .where(eq(planCharge.id, charge.id));
  await recordMove(tx, charge, step.status, attempt.cause);
  return {
    to: step.status,
    cause: attempt.cause,
    nextAttemptOn: step.nextAttemptOn,
    receiptReference: null,
  };
}

/**
 * An account's charge that staff can act on, locked; null when it is not the account's, and `open`
 * false when it is paid, waived or waits for an answer (FR-023).
 */
export async function chargeForStaff(
  tx: Transaction,
  workspaceId: string,
  chargeId: string,
): Promise<(ChargeWithAttempts & { open: boolean }) | null> {
  const charge = await chargeWithAttempts(tx, chargeId, true);
  if (charge?.workspaceId !== workspaceId) return null;
  return { ...charge, open: ["scheduled", "declined", "failed"].includes(charge.status) };
}

/** Staff let an open month go: it is not owed any more, and the days count again from today. */
export async function waiveCharge(
  tx: Transaction,
  charge: ChargeWithAttempts,
  input: { staffUserId: string; note: string; now: Date; today: string },
): Promise<void> {
  await tx
    .update(planCharge)
    .set({
      status: "waived",
      nextAttemptOn: null,
      resolvedOn: input.today,
      waivedBy: input.staffUserId,
      waivedNote: input.note,
      updatedAt: input.now,
    })
    .where(eq(planCharge.id, charge.id));
  await recordMove(tx, charge, "waived", "staff", input.staffUserId);
}

/** Notes that the gateway was asked and gave no answer. */
export async function touchAttempt(db: Database, attemptId: string, now: Date): Promise<void> {
  await db
    .update(planChargeAttempt)
    .set({ checkedAt: now })
    .where(eq(planChargeAttempt.id, attemptId));
}

async function recordMove(
  tx: Transaction,
  charge: { id: string; month: string; workspaceId: string | null },
  to: ChargeState,
  cause: AttemptCause,
  actorUserId: string | null = null,
): Promise<void> {
  const metadata = { month: charge.month, to, cause };
  assertSafeMetadata(metadata, "billing.charge_changed");
  await tx.insert(securityEvent).values({
    type: "billing.charge_changed",
    outcome: "success",
    actorUserId,
    workspaceId: charge.workspaceId,
    targetType: "plan_charge",
    targetId: charge.id,
    metadata,
  });
}

/** A charge's lines for its receipt, by house and in the order of the bill. */
export async function chargeLines(db: Database | Transaction, chargeId: string) {
  return db
    .select({
      propertyName: planChargeLine.propertyName,
      plan: planChargeLine.plan,
      days: planChargeLine.days,
      amountCents: planChargeLine.amountCents,
    })
    .from(planChargeLine)
    .where(eq(planChargeLine.chargeId, chargeId))
    .orderBy(planChargeLine.propertyName, planChargeLine.propertyId, planChargeLine.priceCents);
}
