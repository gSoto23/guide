/** Spec 030 limits (FR-005, FR-030, research D4 and D10; SEC-31), starting values. */
export const BOOKING_NOTE_MAX = 300;
export const BOOKING_PARTY_MIN = 1;
export const BOOKING_PARTY_MAX = 20;

/** Times are offered in 15-minute steps, today's from 30 minutes ahead. */
export const BOOKING_STEP_MINUTES = 15;
export const BOOKING_LEAD_MINUTES = 30;

/** A repeat of the same submit within this many seconds returns the same booking (D11). */
export const BOOKING_REPEAT_SECONDS = 60;

/** Rate limits, each a count per window. */
export const BOOKING_RATE_LIMITS = {
  createPerStay: { max: 10, windowSeconds: 60 * 60 },
  createPerAddress: { max: 30, windowSeconds: 60 * 60 },
  linkOpensPerAccess: { max: 30, windowSeconds: 10 * 60 },
  linkOpensPerAddress: { max: 60, windowSeconds: 10 * 60 },
  answersPerAccess: { max: 60, windowSeconds: 10 * 60 },
} as const;
