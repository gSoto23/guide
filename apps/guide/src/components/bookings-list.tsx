import type { Translate } from "../i18n.js";

/** The statuses, reasons and answers the page script shows on a booking card (spec 030 US3). */
const STATUSES = [
  "pending",
  "proposed",
  "confirmed",
  "past",
  "came",
  "declined",
  "unconfirmed",
  "cancelled",
];
const REASONS = ["no_space", "guest", "stay_changed", "business_out"];
const ANSWER_ERRORS = ["too_late", "already_answered", "example_stay", "offline", "generic"];

/** The booking cards' strings, with their placeholders left for the script to fill. */
export function bookingListTexts(t: Translate): Record<string, string> {
  const raw: Record<string, Record<string, string>> = {
    "benefits.booking.status.proposed": { time: "{time}" },
    "benefits.booking.accept": { time: "{time}" },
    "benefits.booking.partyOther": { count: "{count}" },
  };
  const keys = [
    ...STATUSES.map((status) => `benefits.booking.status.${status}`),
    ...REASONS.map((reason) => `benefits.booking.reasons.${reason}`),
    ...ANSWER_ERRORS.map((code) => `benefits.booking.answerErrors.${code}`),
    "benefits.booking.partyOne",
    "benefits.booking.partyOther",
    "benefits.booking.accept",
    "benefits.booking.notForMe",
    "benefits.booking.cancel",
    "benefits.booking.cancelAsk",
    "benefits.booking.cancelYes",
    "benefits.booking.cancelNo",
  ];
  return Object.fromEntries(keys.map((key) => [key, t(key, raw[key])]));
}

/**
 * «Mis reservas» in Benefits for a house without extras (spec 030 R5, FR-016). Empty and hidden
 * in the cached page; the stay link's script fills it, so no one's bookings are ever in the HTML.
 */
export function MyBookings({ t }: { t: Translate }) {
  return (
    <section className="extra-requests" aria-labelledby="my-bookings-title" data-my-bookings hidden>
      <h2 id="my-bookings-title" className="subtitle">
        {t("benefits.booking.mine")}
      </h2>
      <ul className="requests" />
    </section>
  );
}
