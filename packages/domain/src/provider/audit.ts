/**
 * The staff audit's rules (spec 033, research R2, R5, R6, R8). The heavy-use numbers are also
 * written in migration 0064's `purchase_heavy_use` trigger; a test checks the two agree.
 */

/** A code's sixth live purchase in one Costa Rica day raises `heavy_day` (FR-010). */
export const HEAVY_DAY_PURCHASES = 6;
/** A code's sixteenth live purchase raises `heavy_validity` (FR-011). */
export const HEAVY_VALIDITY_PURCHASES = 16;
/** Two live purchases of a code at one business this close in device time raise `heavy_same_business` (FR-012). */
export const HEAVY_SAME_BUSINESS_MINUTES = 10;
/** A purchase within this distance of the business's pin, after the phone's accuracy, is «En el comercio» (FR-018). */
export const AT_BUSINESS_RADIUS_M = 150;
/** A purchase received more than this after its device time «Llegó tarde» (FR-019, Q11). */
export const LATE_ARRIVAL_MINUTES = 120;
/** «Comercios que no registran»: this many validations without a purchase in the month (FR-020). */
export const NOT_REGISTERING_VALIDATIONS = 3;
/** Staff notes and questions (FR-015, FR-023, FR-026). */
export const AUDIT_NOTE_MAX = 500;
/** A4's lists page at this size (research R11). */
export const ADMIN_AUDIT_PAGE_SIZE = 50;

export type LocationVerdict =
  | { kind: "at_business" }
  | { kind: "away"; meters: number }
  | { kind: "no_business_pin" }
  | { kind: "purged" };

/**
 * Where the purchase was registered, as staff see it: never coordinates, only a verdict and, when
 * away, the distance past the phone's accuracy rounded to 10 m (research R5).
 */
export function locationVerdict(input: {
  businessPinned: boolean;
  purged: boolean;
  distanceM: number | null;
  accuracyM: number | null;
}): LocationVerdict {
  if (input.purged) return { kind: "purged" };
  if (!input.businessPinned || input.distanceM === null) return { kind: "no_business_pin" };
  const beyond = Math.max(0, input.distanceM - (input.accuracyM ?? 0));
  if (beyond <= AT_BUSINESS_RADIUS_M) return { kind: "at_business" };
  return { kind: "away", meters: Math.round(beyond / 10) * 10 };
}

/** «Llegó tarde»: received more than two hours after the phone says it was made. */
export function isLateArrival(deviceTime: Date, receivedAt: Date): boolean {
  return receivedAt.getTime() - deviceTime.getTime() > LATE_ARRIVAL_MINUTES * 60_000;
}
