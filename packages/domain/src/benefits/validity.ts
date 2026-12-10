import { zonedTimeToInstant } from "../guest/window.js";
import { CODE_EXTENSION_DAYS } from "./limits.js";

/**
 * When a Benefits code is valid (spec 028 FR-003, FR-004; research R3): from 00:00 on the stay's
 * check-in day to the end of its checkout day, or of the extension day, in the property's time
 * zone. Computed on every read, so date changes from a calendar refresh apply at once.
 */
export interface CodeValidityInput {
  checkInDate: string;
  checkoutDate: string;
  extendedUntil: string | null;
  revokedAt: Date | null;
  timeZone: string;
}

export type CodeValidityState = "upcoming" | "active" | "expired" | "revoked";

export interface CodeValidity {
  validFrom: Date;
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

/** The latest day a host may extend a code to: checkout plus 30 days. */
export function maxExtensionDate(checkoutDate: string): string {
  return addDays(checkoutDate, CODE_EXTENSION_DAYS);
}

/** The last valid day: the checkout, or the extension clamped to checkout + 30 days. */
export function codeLastDay(checkoutDate: string, extendedUntil: string | null): string {
  if (!extendedUntil || extendedUntil <= checkoutDate) return checkoutDate;
  const max = maxExtensionDate(checkoutDate);
  return extendedUntil < max ? extendedUntil : max;
}

export function benefitCodeValidity(input: CodeValidityInput, now: Date): CodeValidity {
  const lastDay = codeLastDay(input.checkoutDate, input.extendedUntil);
  const validFrom = zonedTimeToInstant(input.checkInDate, "00:00", input.timeZone);
  const endsAt = zonedTimeToInstant(addDays(lastDay, 1), "00:00", input.timeZone);
  const time = now.getTime();
  const state: CodeValidityState = input.revokedAt
    ? "revoked"
    : time < validFrom.getTime()
      ? "upcoming"
      : time >= endsAt.getTime()
        ? "expired"
        : "active";
  return { validFrom, endsAt, lastDay, state };
}
