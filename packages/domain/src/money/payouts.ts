import {
  addBusinessDays,
  lastBusinessDayOfMonth,
  MissingHolidayYear,
  PAYABLE_AFTER_BUSINESS_DAYS,
} from "./business-days.js";
import { nextMonthOf } from "./statement-lines.js";

/**
 * Host shares and payout dates (spec 031 FR-020, FR-022, FR-032; data-model «Derived values»). A
 * share is payable 45 Costa Rica business days after its purchase and once every statement line of
 * the purchase is on a settled statement; it is paid on the first payout date (the last business
 * day of a month) on or after that, and a host's total under ₡5,000 at a payout passes to the next.
 */
export const MIN_PAYOUT_CRC = 5_000;

export const SHARE_STATUSES = [
  "waiting",
  "scheduled",
  "rolls_over",
  "frozen",
  "paid",
  "undated",
] as const;
export type ShareStatus = (typeof SHARE_STATUSES)[number];

/** The day a share becomes payable by time: 45 business days after the purchase's date. */
export function payableDay(earnedOn: string): string {
  return addBusinessDays(earnedOn, PAYABLE_AFTER_BUSINESS_DAYS);
}

/** The first payout date on or after `day`: its month's last business day, or the next month's. */
export function payoutDateOn(day: string): string {
  const month = day.slice(0, 7);
  const last = lastBusinessDayOfMonth(month);
  return day <= last ? last : lastBusinessDayOfMonth(nextMonthOf(month));
}

/** One purchase's share as stored: the sum of its entries and where they stand. */
export interface HostShareInput {
  purchaseId: string;
  /** The sum of all the purchase's entries: the share shown. */
  shareCrc: number;
  /** The sum of the entries not yet in a paid payout. */
  unpaidCrc: number;
  /** The purchase's date in Costa Rica. */
  earnedOn: string;
  /** Every statement line of the purchase is on a paid statement (false with no line yet). */
  settled: boolean;
  /** The payout date of the pending batch holding the share, if one does. */
  frozenOn: string | null;
  /** The latest payment date of the share's entries, when all of them are paid. */
  paidOn: string | null;
}

export interface HostShareView {
  purchaseId: string;
  status: ShareStatus;
  payoutOn: string | null;
  paidOn: string | null;
}

export interface NextPayout {
  payoutOn: string;
  amountCrc: number;
  /** Under ₡5,000 with nothing frozen: it passes to the following payout. */
  rollsOver: boolean;
}

export interface HostPayoutPlan {
  shares: HostShareView[];
  next: NextPayout | null;
}

/**
 * Each share's status and payout date as of `today` (Costa Rica), and the host's next payout. A
 * settled share whose date has passed waits for the next payout; a missing holiday year leaves it
 * undated rather than guessing.
 */
export function planHostShares(shares: readonly HostShareInput[], today: string): HostPayoutPlan {
  const views = shares.map((share): HostShareView => {
    const base = { purchaseId: share.purchaseId, paidOn: null };
    if (share.paidOn !== null && share.unpaidCrc === 0) {
      return { ...base, status: "paid", payoutOn: null, paidOn: share.paidOn };
    }
    if (share.frozenOn !== null) return { ...base, status: "frozen", payoutOn: share.frozenOn };
    if (!share.settled) return { ...base, status: "waiting", payoutOn: null };
    try {
      const due = payoutDateOn(payableDay(share.earnedOn));
      const floor = payoutDateOn(today);
      return { ...base, status: "scheduled", payoutOn: due < floor ? floor : due };
    } catch (error) {
      if (error instanceof MissingHolidayYear)
        return { ...base, status: "undated", payoutOn: null };
      throw error;
    }
  });

  const dated = views.filter((view) => view.status === "scheduled" || view.status === "frozen");
  if (dated.length === 0) return { shares: views, next: null };
  const payoutOn = dated.map((view) => view.payoutOn!).sort()[0]!;
  const unpaid = new Map(shares.map((share) => [share.purchaseId, share.unpaidCrc]));
  const atNext = dated.filter((view) => view.payoutOn === payoutOn);
  const amountCrc = atNext.reduce((sum, view) => sum + (unpaid.get(view.purchaseId) ?? 0), 0);
  const rollsOver =
    amountCrc < MIN_PAYOUT_CRC && atNext.every((view) => view.status === "scheduled");
  if (rollsOver) for (const view of atNext) view.status = "rolls_over";
  return { shares: views, next: { payoutOn, amountCrc, rollsOver } };
}

/** A host's place in the month's payout (A6, FR-031). */
export const HOST_PAYOUT_STATUSES = ["ready", "waiting", "rolls_over", "missing_details"] as const;
export type HostPayoutStatus = (typeof HOST_PAYOUT_STATUSES)[number];

/** One purchase's entries that are in no payout yet. */
export interface OpenShareInput {
  purchaseId: string;
  /** The host_earning ids, all frozen together. */
  earningIds: readonly string[];
  /** Their sum (a correction or cancellation can make it negative). */
  openCrc: number;
  earnedOn: string;
  settled: boolean;
  businessName: string;
}

export interface HostPayoutLine {
  status: HostPayoutStatus;
  /** What is payable at the payout: due by time and settled. */
  amountCrc: number;
  /** Due by time but its business has not paid yet. */
  waitingCrc: number;
  /** The payable purchases. */
  purchases: number;
  /** The purchases due by time whose business has not paid yet, `waitingCrc` of them. */
  waitingPurchases: number;
  /** The first business still to pay, when the host waits for one. */
  waitingFor: string | null;
  /** Every business still to pay, once each, oldest share first (spec 039 drawing 07). */
  waitingBusinesses: string[];
  /** The host_earning ids a frozen payout takes. */
  earningIds: string[];
}

/**
 * A host's line in the payout of `payoutOn` (FR-031, FR-032): the shares due by then and settled
 * are payable; at ₡5,000 or more the host is ready, or missing details; under it, they wait for a
 * business if one still owes a due share, else they pass to the next month. Null when nothing is
 * due yet. A share in a year without a holiday list is never due.
 *
 * `payableBy` is set when a batch is frozen (FR-020): only shares whose payable day has already
 * come are taken, so an export after the month's last business day, or before the payout date,
 * never pays a share early. A6's projection leaves it out.
 */
export function planHostPayout(
  shares: readonly OpenShareInput[],
  hasDetails: boolean,
  payoutOn: string,
  payableBy?: string,
): HostPayoutLine | null {
  const due = shares
    .filter((share) => {
      try {
        const payable = payableDay(share.earnedOn);
        return payoutDateOn(payable) <= payoutOn && (!payableBy || payable <= payableBy);
      } catch (error) {
        if (error instanceof MissingHolidayYear) return false;
        throw error;
      }
    })
    .sort((a, b) => a.earnedOn.localeCompare(b.earnedOn));
  if (due.length === 0) return null;
  const payable = due.filter((share) => share.settled);
  const waiting = due.filter((share) => !share.settled);
  const amountCrc = payable.reduce((sum, share) => sum + share.openCrc, 0);
  const waitingCrc = waiting.reduce((sum, share) => sum + share.openCrc, 0);
  const line = {
    amountCrc,
    waitingCrc,
    purchases: payable.length,
    waitingPurchases: waiting.length,
    waitingFor: waiting[0]?.businessName ?? null,
    waitingBusinesses: [...new Set(waiting.map((share) => share.businessName))],
    earningIds: payable.flatMap((share) => [...share.earningIds]),
  };
  if (amountCrc >= MIN_PAYOUT_CRC) {
    return { ...line, status: hasDetails ? "ready" : "missing_details" };
  }
  return { ...line, status: waiting.length > 0 ? "waiting" : "rolls_over" };
}

/** The bank transfer's reference (contracts/money-api.md): `GUIDESK-{payout_on}-{id prefix}`. */
export function payoutReference(payoutOn: string, payoutId: string): string {
  return `GUIDESK-${payoutOn}-${payoutId.slice(0, 8).toUpperCase()}`;
}
