/** Booking value lists (spec 030 FR-012 to FR-017, data model). */
export const BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "proposed",
  "declined",
  "unconfirmed",
  "cancelled",
  "came",
  "no_show",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Who moved a booking: the guest with the stay link, a business access, or Guidesk itself. */
export const BOOKING_ACTORS = ["guest", "access", "system"] as const;
export type BookingActor = (typeof BOOKING_ACTORS)[number];

/** The reason a booking carries, by status: set exactly for these two. */
export const BOOKING_REASONS = {
  declined: ["no_space"],
  cancelled: ["guest", "stay_changed", "business_out"],
} as const;
export type BookingDeclineReason = (typeof BOOKING_REASONS.declined)[number];
export type BookingCancelReason = (typeof BOOKING_REASONS.cancelled)[number];

/** Statuses no move leaves. */
export const BOOKING_FINAL_STATUSES = ["declined", "unconfirmed", "cancelled"] as const;

/** «Vinieron: registrar» closes this long after a confirmed booking's time (R2, FR-022). */
export const BOOKING_VISIT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Whether «Vinieron: registrar» is open for a confirmed booking: after its time, for 24 hours. */
export function visitOpen(overAt: Date, now: Date): boolean {
  return overAt <= now && now.getTime() < overAt.getTime() + BOOKING_VISIT_WINDOW_MS;
}
