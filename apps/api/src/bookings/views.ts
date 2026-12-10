import type {
  BookingGuestStatus,
  BookingReason,
  GuestBookingAction,
  GuestBookingView,
  ProviderBookingRow,
  ProviderBookingStatus,
  ProviderBookingView,
} from "@guidesk/contracts";
import type { booking } from "@guidesk/db";
import { visitOpen } from "@guidesk/domain";

type BookingRow = typeof booking.$inferSelect;

/** `HH:MM:SS` from Postgres `time` to the `HH:MM` of the contracts. */
const clockOf = (value: string | null): string | null => (value ? value.slice(0, 5) : null);

/** The guest-facing status (data model, "Views computed on read"). */
function guestStatusOf(row: BookingRow, now: Date): BookingGuestStatus {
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

/**
 * What the guest may do now (R1, FR-018, FR-019): answer a proposal before its time, and cancel a
 * pending or proposed booking before `answer_by` or a confirmed one before `over_at`.
 */
export function guestActionsOf(row: BookingRow, now: Date): GuestBookingAction[] {
  const time = now.getTime();
  if (row.status === "proposed" && row.answerBy.getTime() > time) {
    return ["accept", "decline", "cancel"];
  }
  if (row.status === "pending" && row.answerBy.getTime() > time) return ["cancel"];
  if (row.status === "confirmed" && row.overAt.getTime() > time) return ["cancel"];
  return [];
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
    actions: guestActionsOf(row, now),
  };
}

/**
 * The panel's status (data model, D7): a pending or proposed booking past `answer_by` reads as
 * unconfirmed before the tick moves it, so nobody answers it in that minute.
 */
function providerStatusOf(row: BookingRow, now: Date): ProviderBookingStatus {
  if ((row.status === "pending" || row.status === "proposed") && row.answerBy <= now) {
    return "unconfirmed";
  }
  return row.status;
}

/** A row of the panel's lists: no field for the guest, the stay or the house (FR-012). */
export function providerBookingRow(row: BookingRow, now: Date): ProviderBookingRow {
  return {
    id: row.id,
    date: row.localDate,
    time: clockOf(row.localTime),
    party: row.partySize,
    status: providerStatusOf(row, now),
    past: row.status === "confirmed" && row.purchaseId === null && row.overAt <= now,
    arrivedAt: row.createdAt.toISOString(),
    proposal: row.proposedDate ? { date: row.proposedDate, time: clockOf(row.proposedTime) } : null,
  };
}

export interface BookingCodeFacts {
  code: string;
  /** The code's last valid day, `YYYY-MM-DD`. */
  validUntil: string;
}

/**
 * What an access may do now: answer a pending booking before its time; after a confirmed one's
 * time with no purchase, «No llegaron», and «Vinieron: registrar» for 24 hours (R2).
 */
function providerActionsOf(
  row: BookingRow,
  listed: ProviderBookingRow,
  now: Date,
): ProviderBookingView["actions"] {
  if (listed.status === "pending") return ["confirm", "propose", "decline"];
  if (!listed.past) return [];
  return visitOpen(row.overAt, now) ? ["visit", "no_show"] : ["no_show"];
}

/** The panel's booking page (P6): the row, the note, the code and what the access may do. */
export function providerBookingView(
  row: BookingRow,
  code: BookingCodeFacts,
  asks: { time: boolean; party: boolean },
  now: Date,
): ProviderBookingView {
  const listed = providerBookingRow(row, now);
  return {
    ...listed,
    note: row.note,
    code: code.code,
    codeValidUntil: code.validUntil,
    reason: row.reason as BookingReason | null,
    answeredAt: row.answeredAt?.toISOString() ?? null,
    actions: providerActionsOf(row, listed, now),
    asks,
  };
}
