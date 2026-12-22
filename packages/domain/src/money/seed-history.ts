import { addDays } from "../benefits/validity.js";
import { lastBusinessDayOfMonth, MissingHolidayYear } from "./business-days.js";
import { payableDay, payoutDateOn } from "./payouts.js";
import { previousMonthOf } from "./statement-lines.js";

/**
 * The purchase days the seed command uses (spec 031b, research R9), so that on the day a seed is
 * made «Ganancias» shows shares that are paid, roll over, are scheduled and wait, as
 * `planHostShares` computes them. Every day is a Costa Rica date at or before `today`.
 *
 * The seed places the purchases: `rollsOver`, `scheduled` and `paid` at businesses whose
 * statements for those months are paid; `sent` at the businesses whose last-month statement is
 * unpaid; `overdue` at the one whose statement of two months back is unpaid. It keeps the
 * `rollsOver` shares under ₡5,000 in all. An unpaid statement reads as the collections tick leaves
 * it on the run's day: last month's is still sent until its due day (the 10th) has passed, and
 * overdue with its reminders after.
 */
export interface SeedPurchaseDays {
  /** Shares in the paid payout of `paidPayoutOn`: three and four months back. */
  paid: string[];
  /** Shares due on the next payout. */
  rollsOver: string[];
  /** Shares due on a later payout. */
  scheduled: string[];
  /** Last month, on an unpaid statement: sent through the 10th, overdue after. */
  sent: string[];
  /** Two months back, on an unpaid statement, overdue by then. */
  overdue: string[];
  /** This month: no statement yet. */
  thisMonth: string[];
  /** The latest payout day on or before `today`. */
  paidPayoutOn: string;
}

const PER_STATE = 2;

function daysOf(month: string): string[] {
  const days: string[] = [];
  for (let day = `${month}-01`; day.startsWith(month); day = addDays(day, 1)) days.push(day);
  return days;
}

/** `count` days spread across `days`, in order. */
function spread(days: readonly string[], count = PER_STATE): string[] {
  if (days.length <= count) return [...days];
  return Array.from({ length: count }, (_, i) => days[Math.floor((i * days.length) / count)]!);
}

/** The days of `days` that `test` accepts; a day past the holiday list is left out. */
function where(days: readonly string[], test: (day: string) => boolean): string[] {
  return days.filter((day) => {
    try {
      return test(day);
    } catch (error) {
      if (error instanceof MissingHolidayYear) return false;
      throw error;
    }
  });
}

export function seedPurchaseDays(today: string): SeedPurchaseDays {
  const month = today.slice(0, 7);
  const m1 = previousMonthOf(month);
  const m2 = previousMonthOf(m1);
  const m3 = previousMonthOf(m2);
  const m4 = previousMonthOf(m3);
  const next = payoutDateOn(today);
  const paidPayoutOn = lastBusinessDayOfMonth(previousMonthOf(next.slice(0, 7)));
  // A settled share is due on its own payout day, or on the next one when that has passed.
  const due = (day: string) => {
    const own = payoutDateOn(payableDay(day));
    return own < next ? next : own;
  };
  const settled = [...daysOf(m2), ...daysOf(m1)];
  return {
    paid: spread(
      where([...daysOf(m4), ...daysOf(m3)], (day) => payoutDateOn(payableDay(day)) <= paidPayoutOn),
    ),
    rollsOver: spread(where(settled, (day) => due(day) === next)),
    scheduled: spread(where(settled, (day) => due(day) > next)),
    sent: spread(daysOf(m1)),
    overdue: spread(daysOf(m2)),
    thisMonth: spread(daysOf(month).filter((day) => day <= today)),
    paidPayoutOn,
  };
}
