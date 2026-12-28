import { zonedTimeToInstant } from "../guest/window.js";
import { CODE_DAYS_AFTER_CHECKOUT } from "./limits.js";

/**
 * When a Benefits code is valid (spec 028 FR-003 and FR-004, amended 2026-12-27; research R3): from
 * the moment it is created to the end of the day 30 days after checkout, in the property's time
 * zone, for every stay and with no host action. A revoked code (a cancelled or hidden stay) never
 * works again. Computed on every read, so date changes from a calendar refresh apply at once.
 */
export interface CodeValidityInput {
  checkoutDate: string;
  revokedAt: Date | null;
  timeZone: string;
}

export type CodeValidityState = "active" | "expired" | "revoked";

export interface CodeValidity {
  /** The first instant after the last valid day (exclusive). */
  endsAt: Date;
  /** The last valid day, `YYYY-MM-DD` in the property's time zone. */
  lastDay: string;
  state: CodeValidityState;
}

/** Adds whole days to a `YYYY-MM-DD` date. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year as number, (month as number) - 1, (day as number) + days));
  return next.toISOString().slice(0, 10);
}

/** The last valid day: 30 days after checkout. */
export function codeLastDay(checkoutDate: string): string {
  return addDays(checkoutDate, CODE_DAYS_AFTER_CHECKOUT);
}

/** The end of the last valid day: 00:00 the day after, in the property's time zone. */
export function codeEndsAt(checkoutDate: string, timeZone: string): Date {
  return zonedTimeToInstant(addDays(codeLastDay(checkoutDate), 1), "00:00", timeZone);
}

export function benefitCodeValidity(input: CodeValidityInput, now: Date): CodeValidity {
  const lastDay = codeLastDay(input.checkoutDate);
  const endsAt = codeEndsAt(input.checkoutDate, input.timeZone);
  const state: CodeValidityState = input.revokedAt
    ? "revoked"
    : now.getTime() >= endsAt.getTime()
      ? "expired"
      : "active";
  return { endsAt, lastDay, state };
}
