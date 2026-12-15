import { addDays } from "../benefits/validity.js";
import { zonedTimeToInstant } from "../guest/window.js";
import { todayIn } from "../properties/stays.js";
import { HOLIDAYS_CR } from "./holidays-cr.js";

/**
 * Costa Rica business days (spec 031 FR-021, FR-022, ADR-0012): Saturdays, Sundays and the year's
 * holidays are not business days. Counting into a year with no holiday list fails instead of
 * guessing, so a share is never paid early.
 */
export const COSTA_RICA_TIME_ZONE = "America/Costa_Rica";

/** Business days from a purchase until its host share is payable (ADR-0012). */
export const PAYABLE_AFTER_BUSINESS_DAYS = 45;

export class MissingHolidayYear extends Error {
  constructor(readonly year: number) {
    super(`No Costa Rica holiday list for ${year}`);
    this.name = "MissingHolidayYear";
  }
}

const holidaySets = new Map<number, ReadonlySet<string>>(
  Object.entries(HOLIDAYS_CR).map(([year, days]) => [Number(year), new Set(days)]),
);

/** True when the year has a holiday list. */
export function hasHolidayYear(year: number): boolean {
  return holidaySets.has(year);
}

/** A `YYYY-MM-DD` date's day of the week, 0 for Sunday. */
function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** True for a weekday that is not a holiday; throws `MissingHolidayYear` for a year with no list. */
export function isBusinessDay(date: string): boolean {
  const year = Number(date.slice(0, 4));
  const holidays = holidaySets.get(year);
  if (!holidays) throw new MissingHolidayYear(year);
  const day = weekday(date);
  return day !== 0 && day !== 6 && !holidays.has(date);
}

/** The date `count` business days after `date` (the day itself does not count). */
export function addBusinessDays(date: string, count: number): string {
  let current = date;
  let left = count;
  while (left > 0) {
    current = addDays(current, 1);
    if (isBusinessDay(current)) left -= 1;
  }
  return current;
}

/** The last business day of a `YYYY-MM` month: the month's payout date (FR-022). */
export function lastBusinessDayOfMonth(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  let current = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
  while (!isBusinessDay(current)) current = addDays(current, -1);
  return current;
}

/** An instant's date in Costa Rica. */
export function costaRicaDate(instant: Date): string {
  return todayIn(COSTA_RICA_TIME_ZONE, instant);
}

/** The next midnight in Costa Rica after `instant`: when a Costa Rica day's limits start again. */
export function nextCostaRicaMidnight(instant: Date): Date {
  return zonedTimeToInstant(addDays(costaRicaDate(instant), 1), "00:00", COSTA_RICA_TIME_ZONE);
}
