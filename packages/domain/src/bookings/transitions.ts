import type { BookingActor, BookingStatus } from "./model.js";

/**
 * The allowed booking moves (spec 030 data model, research D6). Time conditions (before
 * `answer_by`, after `over_at`) are checked by the caller; the database trigger `booking_guard`
 * refuses every move not listed here. The guest's moves are the founder's R1 answer (2026-12-10):
 * the guest accepts or rejects a proposal and cancels before the time, from the guide.
 */
interface BookingTransition {
  from: BookingStatus | null;
  to: BookingStatus;
  actor: BookingActor;
}

export const BOOKING_TRANSITIONS: readonly BookingTransition[] = [
  { from: null, to: "pending", actor: "guest" },
  { from: "pending", to: "confirmed", actor: "access" },
  { from: "pending", to: "proposed", actor: "access" },
  { from: "pending", to: "declined", actor: "access" },
  { from: "pending", to: "unconfirmed", actor: "system" },
  { from: "proposed", to: "unconfirmed", actor: "system" },
  { from: "proposed", to: "confirmed", actor: "guest" },
  { from: "pending", to: "cancelled", actor: "guest" },
  { from: "proposed", to: "cancelled", actor: "guest" },
  { from: "confirmed", to: "cancelled", actor: "guest" },
  { from: "pending", to: "cancelled", actor: "system" },
  { from: "proposed", to: "cancelled", actor: "system" },
  { from: "confirmed", to: "cancelled", actor: "system" },
  { from: "confirmed", to: "no_show", actor: "access" },
  { from: "confirmed", to: "came", actor: "system" },
  { from: "no_show", to: "came", actor: "system" },
  { from: "came", to: "confirmed", actor: "system" },
  { from: "came", to: "no_show", actor: "system" },
];

export function canMove(
  from: BookingStatus | null,
  to: BookingStatus,
  actor: BookingActor,
): boolean {
  return BOOKING_TRANSITIONS.some(
    (row) => row.from === from && row.to === to && row.actor === actor,
  );
}

/** The statuses a move to `to` by `actor` may start from, for a conditional UPDATE (D6). */
export function movableFrom(to: BookingStatus, actor: BookingActor): BookingStatus[] {
  return BOOKING_TRANSITIONS.filter(
    (row) => row.to === to && row.actor === actor && row.from !== null,
  ).map((row) => row.from as BookingStatus);
}
