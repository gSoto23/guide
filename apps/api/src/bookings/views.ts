import type { BookingGuestStatus, BookingReason, GuestBookingView } from "@guidesk/contracts";
import type { booking } from "@guidesk/db";

type BookingRow = typeof booking.$inferSelect;

/** `HH:MM:SS` from Postgres `time` to the `HH:MM` of the contracts. */
export const clockOf = (value: string | null): string | null => (value ? value.slice(0, 5) : null);

/** The guest-facing status (data model, "Views computed on read"). */
export function guestStatusOf(row: BookingRow, now: Date): BookingGuestStatus {
  const time = now.getTime();
  switch (row.status) {
    case "pending":
    case "proposed":
      return row.answerBy.getTime() > time ? row.status : "unconfirmed";
    case "confirmed":
      return row.overAt.getTime() > time || row.purchaseId ? "confirmed" : "past";
    case "no_show":
      return "past";
    default:
      return row.status;
  }
}

/** What the stay link sees of one of its bookings: no field for the guest, the stay or the house. */
export function guestBookingView(
  row: BookingRow,
  businessName: string,
  now: Date,
): GuestBookingView {
  return {
    id: row.id,
    businessId: row.businessId,
    businessName,
    date: row.localDate,
    time: clockOf(row.localTime),
    party: row.partySize,
    status: guestStatusOf(row, now),
    reason: row.reason as BookingReason | null,
    proposal: row.proposedDate ? { date: row.proposedDate, time: clockOf(row.proposedTime) } : null,
    createdAt: row.createdAt.toISOString(),
    // R1 is open: no guest actions until the founder chooses (T047).
    actions: [],
  };
}
