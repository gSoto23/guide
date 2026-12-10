/**
 * Booking value lists (spec 030 FR-012 to FR-017, data model). The guest moves wait on the
 * founder's R1 (tasks T047); the statuses and reasons below cover every R1 option.
 */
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
