import type { BookingActor, BookingStatus } from "./model.js";

/**
 * The allowed booking moves (spec 030 data model, research D6). Time conditions (before
 * `answer_by`, after `over_at`) are checked by the caller; the database trigger `booking_guard`
 * refuses every move not listed here.
 *
 * R1 is open (tasks T047): rows tagged `r1` exist only under that option, (a) the guest answers a
 * proposal and cancels from the guide, (b) the business records what the guest said on WhatsApp.
 */
export type BookingR1Option = "a" | "b";

interface BookingTransition {
  from: BookingStatus | null;
  to: BookingStatus;
  actor: BookingActor;
  r1?: BookingR1Option;
}

export const BOOKING_TRANSITIONS: readonly BookingTransition[] = [
  { from: null, to: "pending", actor: "guest" },
  { from: "pending", to: "confirmed", actor: "access" },
  { from: "pending", to: "proposed", actor: "access" },
  { from: "pending", to: "declined", actor: "access" },
  { from: "pending", to: "unconfirmed", actor: "system" },
  { from: "proposed", to: "unconfirmed", actor: "system" },
  { from: "proposed", to: "confirmed", actor: "guest", r1: "a" },
  { from: "pending", to: "cancelled", actor: "guest", r1: "a" },
  { from: "proposed", to: "cancelled", actor: "guest", r1: "a" },
  { from: "confirmed", to: "cancelled", actor: "guest", r1: "a" },
  { from: "proposed", to: "confirmed", actor: "access", r1: "b" },
  { from: "proposed", to: "cancelled", actor: "access", r1: "b" },
  { from: "pending", to: "cancelled", actor: "system" },
  { from: "proposed", to: "cancelled", actor: "system" },
  { from: "confirmed", to: "cancelled", actor: "system" },
  { from: "confirmed", to: "no_show", actor: "access" },
  { from: "confirmed", to: "came", actor: "system" },
  { from: "no_show", to: "came", actor: "system" },
  { from: "came", to: "confirmed", actor: "system" },
  { from: "came", to: "no_show", actor: "system" },
];

/** The founder's R1 answer; null until then, so no R1 row is allowed (tasks T047 sets it). */
export const BOOKING_R1: BookingR1Option | null = null;

const applies = (row: BookingTransition, r1: BookingR1Option | null) =>
  row.r1 === undefined || row.r1 === r1;

export function canMove(
  from: BookingStatus | null,
  to: BookingStatus,
  actor: BookingActor,
  r1: BookingR1Option | null = BOOKING_R1,
): boolean {
  return BOOKING_TRANSITIONS.some(
    (row) => row.from === from && row.to === to && row.actor === actor && applies(row, r1),
  );
}

/** The statuses a move to `to` by `actor` may start from, for a conditional UPDATE (D6). */
export function movableFrom(
  to: BookingStatus,
  actor: BookingActor,
  r1: BookingR1Option | null = BOOKING_R1,
): BookingStatus[] {
  return BOOKING_TRANSITIONS.filter(
    (row) => row.to === to && row.actor === actor && row.from !== null && applies(row, r1),
  ).map((row) => row.from as BookingStatus);
}
