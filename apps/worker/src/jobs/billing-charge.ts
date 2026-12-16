import {
  chargeLines,
  chargeWithAttempts,
  closeAttempt,
  firstBillingMonth,
  openAttempt,
  reuseAttempt,
  storedCard,
  touchAttempt,
  type AttemptAnswer,
  type ChargeAttempt,
  type ChargeMove,
  type ChargeWithAttempts,
  type Database,
  type Transaction,
} from "@guidesk/db";
import {
  CHARGE_HOUR,
  COSTA_RICA_TIME_ZONE,
  costaRicaDate,
  formatUsd,
  JOB_QUEUES,
  type AttemptCause,
  type BillingChargeJob,
} from "@guidesk/domain";
import { renderBillingDeclined, renderBillingReceipt } from "@guidesk/emails";
import type { PaymentPort } from "@guidesk/integrations";
import { describeError, reportAlert } from "@guidesk/observability";
import type { VaultDecrypter } from "@guidesk/vault/decrypt";
import { cardSecret } from "./billing-cards.js";
import { membersOf } from "./chat-reply.js";
import type { AlertFn } from "./money-dead-letter.js";
import { day, monthLabel, type QueueEmail } from "./money-emails.js";
import { runInJobSpan, type JobSpanDeps } from "./span.js";

/**
 * One plan charge (spec 034b US3 and US4, research R6 and R7). A try is stored with its order number
 * before the call, and only the gateway's order status ends it: after a timeout or a lost worker, the
 * next run asks about the same order and never sends the month twice. What to do follows from the
 * charge's own state, so a lost or repeated job changes nothing.
 */
export interface BillingChargeDeps {
  db: Database;
  payments: PaymentPort;
  decrypter: VaultDecrypter;
  queueEmail: QueueEmail;
  portalUrl: string;
  now?: () => Date;
  span?: JobSpanDeps;
  alert?: AlertFn;
}

export type BillingChargeOutcome =
  | "paid"
  | "declined"
  | "no_card"
  /** Sent, and the gateway has not said how it ended. */
  | "waiting"
  /** The gateway confirmed another amount: never taken as paid. */
  | "mismatch"
  | "nothing_to_do";

/** An order the gateway does not know this long after it was sent never reached it. */
const SEND_AGAIN_AFTER_MS = 15 * 60_000;
const ALERT_AFTER_MS = 24 * 3_600_000;

export function costaRicaHour(now: Date): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: COSTA_RICA_TIME_ZONE,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
}

/** Why this charge should be tried now, or null when it should not. */
function causeNow(
  charge: ChargeWithAttempts,
  input: { now: Date; firstMonth: string | null; staff: boolean },
): AttemptCause | null {
  const { status } = charge;
  if (!charge.workspaceId || status === "sent" || status === "paid" || status === "waived") {
    return null;
  }
  if (input.staff) return "staff";
  // Charging stopped, or starts after this month (B1).
  if (charge.demo || input.firstMonth === null || charge.month < input.firstMonth) return null;
  if (
    status !== "failed" &&
    charge.nextAttemptOn !== null &&
    charge.nextAttemptOn <= costaRicaDate(input.now) &&
    costaRicaHour(input.now) >= CHARGE_HOUR
  ) {
    return charge.attempts.some((attempt) => attempt.cause === "scheduled") ? "retry" : "scheduled";
  }
  // A card this month was never tried with (FR-021).
  const untried = charge.card !== null && charge.attempts.at(-1)?.cardId !== charge.card.id;
  return status !== "scheduled" && untried ? "new_card" : null;
}

export async function runBillingCharge(
  deps: BillingChargeDeps,
  job: BillingChargeJob,
): Promise<BillingChargeOutcome> {
  let staff = job.cause === "staff";
  let outcome: BillingChargeOutcome = "nothing_to_do";
  // More than one round only when a card was saved while the earlier try waited for its answer.
  for (let round = 0; round < 3; round += 1) {
    const charge = await chargeWithAttempts(deps.db, job.chargeId);
    if (!charge) return outcome;
    const waiting = charge.attempts.find((attempt) => attempt.result === null);
    if (waiting) {
      staff = false;
      outcome = await settle(deps, charge, waiting);
      if (outcome !== "declined") return outcome;
      continue;
    }
    const input = {
      now: deps.now?.() ?? new Date(),
      firstMonth: await firstBillingMonth(deps.db),
      staff,
    };
    if (causeNow(charge, input) === null) return outcome;
    const earlier = await paidEarlier(deps, charge);
    if (earlier) return earlier;
    const opened = await deps.db.transaction(async (tx) => {
      const locked = await chargeWithAttempts(tx, job.chargeId, true);
      const cause = locked && causeNow(locked, input);
      if (!locked || !cause) return null;
      const { attempt, move } = await openAttempt(tx, locked, cause, momentOf(input.now));
      if (move) await announce(deps, tx, locked, attempt, move, "no_card");
      return { charge: locked, attempt };
    });
    if (!opened) return outcome;
    if (opened.attempt.result === "no_card") return "no_card";
    staff = false;
    await send(deps, opened.charge, opened.attempt);
    outcome = await settle(deps, opened.charge, opened.attempt);
    if (outcome !== "declined") return outcome;
  }
  return outcome;
}

const momentOf = (now: Date) => ({ now, today: costaRicaDate(now) });

/** Sends the try's order. A failure to send is left to the next runs, which ask about the order. */
async function send(
  deps: BillingChargeDeps,
  charge: ChargeWithAttempts,
  attempt: ChargeAttempt,
): Promise<void> {
  const card = attempt.cardId ? await storedCard(deps.db, attempt.cardId) : null;
  const secret = card && (await cardSecret(deps, card));
  if (!secret || !attempt.orderNumber) return;
  try {
    await deps.payments.chargeCard({
      orderNumber: attempt.orderNumber,
      amountCents: charge.totalCents,
      currency: "USD",
      ...secret,
    });
  } catch (error) {
    console.error(`plan charge ${charge.id} was not sent: ${describeError(error)}`);
  }
}

/** Asks the gateway how the try's order ended, and writes it. */
async function settle(
  deps: BillingChargeDeps,
  charge: ChargeWithAttempts,
  attempt: ChargeAttempt,
  resend = true,
): Promise<BillingChargeOutcome> {
  const now = deps.now?.() ?? new Date();
  const answer = await deps.payments.orderStatus(attempt.orderNumber!);
  if (answer.status === "paid") {
    if (!rightAmount(deps, charge, answer)) {
      await touchAttempt(deps.db, attempt.id, now);
      return "mismatch";
    }
    return close(deps, charge, attempt, { result: "paid", reference: answer.reference });
  }
  if (answer.status === "declined") {
    return close(deps, charge, attempt, { result: "declined", code: answer.code });
  }
  const waited = now.getTime() - attempt.sentAt.getTime();
  if (answer.status === "not_found" && resend && waited >= SEND_AGAIN_AFTER_MS) {
    const ready = await deps.db.transaction(async (tx) => {
      const locked = await chargeWithAttempts(tx, charge.id, true);
      const current = locked?.attempts.find((one) => one.id === attempt.id);
      if (!locked || !current || current.result !== null) return null;
      const move = await reuseAttempt(tx, locked, current, momentOf(now));
      if (move) await announce(deps, tx, locked, current, move, "no_card");
      return { noCard: move !== null, cardId: locked.card?.id ?? null };
    });
    if (!ready) return "nothing_to_do";
    if (ready.noCard) return "no_card";
    const again = { ...attempt, cardId: ready.cardId };
    await send(deps, charge, again);
    return settle(deps, charge, again, false);
  }
  await touchAttempt(deps.db, attempt.id, now);
  // Once a day, in the morning: an order with no answer for a day needs a person.
  if (waited >= ALERT_AFTER_MS && costaRicaHour(now) === CHARGE_HOUR) {
    (deps.alert ?? reportAlert)("billing_charge_unanswered", {
      charge: charge.id,
      month: charge.month,
    });
  }
  return "waiting";
}

/**
 * Whether an order the gateway declined, or that it never had, turned out paid after all: then the
 * month is paid and nothing new is sent. Nothing is sent either when it was paid with another amount,
 * which a person must look at, or with no answer now: then the job fails and is tried again.
 */
async function paidEarlier(
  deps: BillingChargeDeps,
  charge: ChargeWithAttempts,
): Promise<"paid" | "mismatch" | null> {
  for (const attempt of charge.attempts) {
    if (!attempt.orderNumber) continue;
    const answer = await deps.payments.orderStatus(attempt.orderNumber);
    if (answer.status === "unknown") {
      throw new Error(`plan charge ${charge.id}: an earlier order has no answer`);
    }
    if (answer.status !== "paid") continue;
    if (!rightAmount(deps, charge, answer)) return "mismatch";
    await close(deps, charge, attempt, { result: "paid", reference: answer.reference });
    return "paid";
  }
  return null;
}

/** FR-015: an amount or a currency that differs is never taken as paid, and a person must look. */
function rightAmount(
  deps: BillingChargeDeps,
  charge: ChargeWithAttempts,
  answer: { amountCents: number; currency: string },
): boolean {
  if (answer.amountCents === charge.totalCents && answer.currency === charge.currency) return true;
  (deps.alert ?? reportAlert)("billing_amount_mismatch", {
    charge: charge.id,
    month: charge.month,
  });
  return false;
}

async function close(
  deps: BillingChargeDeps,
  charge: ChargeWithAttempts,
  attempt: ChargeAttempt,
  answer: Exclude<AttemptAnswer, { result: "no_card" }>,
): Promise<BillingChargeOutcome> {
  const now = deps.now?.() ?? new Date();
  return deps.db.transaction(async (tx) => {
    const locked = await chargeWithAttempts(tx, charge.id, true);
    const current = locked?.attempts.find((one) => one.id === attempt.id);
    // Another run wrote it first.
    if (!locked || !current || current.result !== attempt.result) return "nothing_to_do";
    const move = await closeAttempt(tx, locked, current, answer, momentOf(now));
    await announce(deps, tx, locked, current, move, "card");
    return answer.result;
  });
}

/** The receipt, or the notice of a failed try, to the owner, in the move's own transaction. */
async function announce(
  deps: BillingChargeDeps,
  tx: Transaction,
  charge: ChargeWithAttempts,
  attempt: ChargeAttempt,
  move: ChargeMove,
  reason: "card" | "no_card",
): Promise<void> {
  if (!charge.workspaceId) return;
  const lines = move.to === "paid" ? await chargeLines(tx, charge.id) : [];
  const paidWith = attempt.cardId ? await storedCard(tx, attempt.cardId) : null;
  for (const owner of await membersOf(tx, charge.workspaceId, ["owner"])) {
    const { locale } = owner;
    const details = {
      accountName: charge.accountName,
      monthLabel: monthLabel(locale, charge.month),
      total: formatUsd(locale, charge.totalCents),
      planLink: `${deps.portalUrl}/${locale}/settings/plan`,
    };
    const rendered =
      move.receiptReference !== null
        ? await renderBillingReceipt(locale, {
            ...details,
            lines: lines.map((line) => ({
              house: line.propertyName,
              plan: line.plan,
              days: line.days,
              amount: formatUsd(locale, line.amountCents),
            })),
            card: paidWith,
            reference: move.receiptReference,
          })
        : await renderBillingDeclined(locale, {
            ...details,
            reason,
            retryOn: move.nextAttemptOn && day(locale, move.nextAttemptOn),
          });
    await deps.queueEmail(
      {
        to: owner.email,
        ...rendered,
        template: move.to === "paid" ? "billing.receipt" : "billing.declined",
      },
      tx,
    );
  }
}

export function createBillingChargeHandler(deps: BillingChargeDeps) {
  return async (jobs: { id: string; data: unknown }[]): Promise<void> => {
    for (const job of jobs) {
      const data = job.data as Partial<BillingChargeJob> | null;
      if (typeof data?.chargeId !== "string") {
        console.error(`billing charge job ${job.id} has an invalid payload; dropping it`);
        continue;
      }
      await runInJobSpan(
        { queue: JOB_QUEUES.billingCharge, attributes: { "job.id": job.id } },
        async (span) => {
          span.set({ "job.outcome": await runBillingCharge(deps, data as BillingChargeJob) });
        },
        deps.span,
      );
    }
  };
}
