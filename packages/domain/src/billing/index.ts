import { addDays } from "../benefits/validity.js";
import { nextMonthOf } from "../money/statement-lines.js";
import { planPrices, priceCents, type Plan } from "../plans/index.js";

/**
 * Card billing for plans (spec 034b): the month's days and amounts, the charge's path and its
 * dates. Days are Costa Rica days (`YYYY-MM-DD`), months are `YYYY-MM` and amounts are integer USD
 * cents.
 */
export const BILLING_CURRENCY = "USD";

/** The charge's states (FR-016). `scheduled` waits for its first attempt, `sent` for an answer. */
export const CHARGE_STATES = ["scheduled", "sent", "declined", "failed", "paid", "waived"] as const;
export type ChargeState = (typeof CHARGE_STATES)[number];

/** From this hour of the day, in Costa Rica, charges follow the calendar: their emails come by day. */
export const CHARGE_HOUR = 8;

/** Why an attempt was sent. Only the first two follow the calendar (FR-019, FR-021, FR-023). */
export const ATTEMPT_CAUSES = ["scheduled", "retry", "new_card", "staff"] as const;
export type AttemptCause = (typeof ATTEMPT_CAUSES)[number];

/** How an attempt ended; a missing result means the gateway has not confirmed one yet. */
export const ATTEMPT_RESULTS = ["paid", "declined", "no_card"] as const;
export type AttemptResult = (typeof ATTEMPT_RESULTS)[number];

export const CARD_REMOVAL_REASONS = ["replaced", "removed", "ownership", "deleted"] as const;
export type CardRemovalReason = (typeof CARD_REMOVAL_REASONS)[number];

/** The states of a month that is still owed. */
export type OpenChargeState = Exclude<ChargeState, "paid" | "waived">;

/**
 * A day on which a house was created, changed plan, or was removed or restored: its plan at the end
 * of the day (or when it stopped being active) and whether it was still active then.
 */
export interface PlanChangeDay {
  propertyId: string;
  day: string;
  plan: Plan;
  activeAfter: boolean;
}

/** The account's volume prices from a day on; null is the list price. */
export interface PriceChangeDay {
  effectiveOn: string;
  proCents: number | null;
  businessCents: number | null;
}

/** Days that are not billed (B3): from the last failed retry up to the day before `until`. */
export interface NotBilledDays {
  from: string;
  until: string | null;
}

export interface BillLine {
  propertyId: string;
  plan: Plan;
  priceCents: number;
  days: number;
  amountCents: number;
}

export interface MonthBill {
  /** By house, then by the day each plan and price began. Free days are listed at 0. */
  lines: BillLine[];
  totalCents: number;
}

function daysOf(month: string): string[] {
  const days: string[] = [];
  const end = `${nextMonthOf(month)}-01`;
  for (let day = `${month}-01`; day < end; day = addDays(day, 1)) days.push(day);
  return days;
}

/**
 * A month's bill from the recorded changes (FR-011, FR-012). A day counts when the house was active
 * for any part of it, on the plan it had at the end of that day, at that day's price. Days of the
 * month still to come follow the last change, so the current month gives the estimate.
 */
export function monthBill(input: {
  month: string;
  changes: readonly PlanChangeDay[];
  prices: readonly PriceChangeDay[];
  notBilled: readonly NotBilledDays[];
}): MonthBill {
  const days = daysOf(input.month);
  const prices = [...input.prices].sort((a, b) => a.effectiveOn.localeCompare(b.effectiveOn));
  const pricesOn = new Map(
    days.map((day) => {
      const last = prices.filter((price) => price.effectiveOn <= day).at(-1);
      return [
        day,
        planPrices({
          proCents: last?.proCents ?? null,
          businessCents: last?.businessCents ?? null,
        }),
      ];
    }),
  );
  const billable = days.filter(
    (day) =>
      !input.notBilled.some((gap) => gap.from <= day && (gap.until === null || day < gap.until)),
  );
  const billableDays = new Set(billable);

  const houses = new Map<string, PlanChangeDay[]>();
  for (const change of input.changes) {
    const own = houses.get(change.propertyId);
    if (own) own.push(change);
    else houses.set(change.propertyId, [change]);
  }

  const lines: BillLine[] = [];
  for (const [propertyId, changes] of [...houses].sort(([a], [b]) => a.localeCompare(b))) {
    changes.sort((a, b) => a.day.localeCompare(b.day));
    const byDay = new Map(changes.map((change) => [change.day, change]));
    const before = changes.filter((change) => change.day < days[0]!).at(-1);
    let current: Plan | null = before?.activeAfter ? before.plan : null;
    const own = new Map<string, BillLine>();
    for (const day of days) {
      const change = byDay.get(day);
      const plan = change ? change.plan : current;
      if (change) current = change.activeAfter ? change.plan : null;
      if (plan === null || !billableDays.has(day)) continue;
      const price = priceCents(plan, pricesOn.get(day)!);
      const key = `${plan}:${price}`;
      const line = own.get(key);
      if (line) line.days += 1;
      else own.set(key, { propertyId, plan, priceCents: price, days: 1, amountCents: 0 });
    }
    lines.push(...withAmounts([...own.values()], days.length));
  }
  return { lines, totalCents: lines.reduce((sum, line) => sum + line.amountCents, 0) };
}

/**
 * A house's amount is rounded to the cent once, half up (FR-012). Its lines share that amount by
 * the largest remainder, so each is within a cent of its own value and they always add up.
 */
function withAmounts(lines: BillLine[], daysInMonth: number): BillLine[] {
  const shares = lines.map((line) => {
    const product = line.priceCents * line.days;
    return {
      line,
      cents: Math.floor(product / daysInMonth),
      remainder: product % daysInMonth,
    };
  });
  const product = lines.reduce((sum, line) => sum + line.priceCents * line.days, 0);
  const amount = Math.floor((2 * product + daysInMonth) / (2 * daysInMonth));
  let left = amount - shares.reduce((sum, share) => sum + share.cents, 0);
  for (const share of [...shares].sort((a, b) => b.remainder - a.remainder)) {
    if (left <= 0) break;
    share.cents += 1;
    left -= 1;
  }
  return shares.map(({ line, cents }) => ({ ...line, amountCents: cents }));
}

/** Days after the first attempt on which a declined charge is tried again (FR-019). */
const RETRY_AFTER_DAYS = [3, 7] as const;

export interface ChargeStep {
  status: ChargeState;
  nextAttemptOn: string | null;
}

/**
 * Where a charge goes when an attempt is confirmed declined, or finds no card (B2). The calendar's
 * own attempts move it to the next retry, then to `failed`; a try caused by a new card or by staff
 * puts it back where it was. A retry is never planned for today or a day that passed.
 */
export function chargeAfterDecline(input: {
  cause: AttemptCause;
  /** The charge's `scheduled` and `retry` attempts so far, this one included. */
  automaticAttempts: number;
  firstAttemptOn: string;
  today: string;
  before: ChargeStep;
}): ChargeStep {
  if (input.cause === "new_card" || input.cause === "staff") return input.before;
  const after = RETRY_AFTER_DAYS[input.automaticAttempts - 1];
  if (after === undefined) return { status: "failed", nextAttemptOn: null };
  const planned = addDays(input.firstAttemptOn, after);
  const tomorrow = addDays(input.today, 1);
  return { status: "declined", nextAttemptOn: planned > tomorrow ? planned : tomorrow };
}

/** Guidesk's order number for an attempt: unique for the gateway forever (FR-014). */
export function orderNumber(month: string, chargeId: string, attempt: number): string {
  return `GD-${month.replace("-", "")}-${chargeId.slice(-12).toUpperCase()}-${attempt}`;
}

/** Days between setting the first month and its 1st, at the least (B1). */
export const BILLING_NOTICE_DAYS = 30;

/** The earliest first month staff can set today (FR-018). */
export function earliestBillingMonth(today: string): string {
  const earliest = addDays(today, BILLING_NOTICE_DAYS);
  const month = earliest.slice(0, 7);
  return earliest === `${month}-01` ? month : nextMonthOf(month);
}
