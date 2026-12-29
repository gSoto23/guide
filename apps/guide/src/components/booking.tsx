import type { GuestBenefitsBusiness } from "@guidesk/contracts";
import { addDays, bookingDays, bookingTimes, todayIn, type BookingWindow } from "@guidesk/domain";
import { bookingDayLabel, type BookingFormData } from "../client/bookings.js";
import type { GuestLocale, Translate } from "../i18n.js";
import { WhatsAppButton } from "@guidesk/guest-ui";

type Booking = NonNullable<GuestBenefitsBusiness["booking"]>;

/** Days the cached form lists without script (research D4); the API checks the code's days. */
export const BOOKING_PAGE_DAYS = 14;
/** How far ahead the cached form looks for its open days. */
const LOOK_AHEAD_DAYS = 60;

/**
 * The cached form's choices, the same for every stay: the next 14 open days and every time those
 * days offer. The stay link's script narrows both to the stay's code.
 */
function cachedBookingChoices(
  business: GuestBenefitsBusiness,
  booking: Booking,
  now = new Date(),
): { days: string[]; times: string[] } {
  const today = todayIn(booking.timeZone, now);
  const span: BookingWindow = { firstDay: today, lastDay: addDays(today, LOOK_AHEAD_DAYS) };
  const days = bookingDays(business.hours, span, booking.asksTime, now, booking.timeZone).slice(
    0,
    BOOKING_PAGE_DAYS,
  );
  const times = booking.asksTime
    ? [
        ...new Set(
          days.flatMap((day) => bookingTimes(business.hours, day, span, now, booking.timeZone)),
        ),
      ].sort()
    : [];
  return { days, times };
}

/**
 * The booking form of G9 (spec 030 FR-003, FR-004, FR-009): a real form post without script, a
 * JSON submit with it. Hora and Personas only when the business asks them.
 */
export function BookingForm({
  business,
  booking,
  publicId,
  locale,
  t,
  idPrefix,
  listedInExtras,
  error,
}: {
  business: GuestBenefitsBusiness;
  booking: Booking;
  publicId: string;
  locale: GuestLocale;
  t: Translate;
  idPrefix: string;
  /** Where the guest finds the booking afterwards: Extras, or Benefits without extras (R5). */
  listedInExtras: boolean;
  /** A refusal's text after a form post, from the page address. */
  error?: string | null;
}) {
  const { days, times } = cachedBookingChoices(business, booking);
  const data: BookingFormData = { hours: business.hours, ...booking };
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <form
      className="extra-form booking-form"
      method="post"
      action={`/api/v1/guest/bookings?lang=${locale}`}
      data-booking-form={JSON.stringify(data)}
    >
      <input type="hidden" name="publicId" value={publicId} />
      <input type="hidden" name="businessId" value={business.id} />
      <div className="field">
        <label className="label" htmlFor={id("date")}>
          {t("benefits.booking.date")}
        </label>
        <select className="field-input" id={id("date")} name="date" required>
          {days.map((day) => (
            <option key={day} value={day}>
              {bookingDayLabel(day, locale, todayIn(booking.timeZone).slice(0, 4))}
            </option>
          ))}
        </select>
        <p className="field-hint" data-booking-until hidden />
      </div>
      {booking.asksTime ? (
        <div className="field">
          <label className="label" htmlFor={id("time")}>
            {t("benefits.booking.time")}
          </label>
          <select className="field-input" id={id("time")} name="time" required>
            {times.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {booking.asksParty ? (
        <div className="field">
          <label className="label" htmlFor={id("party")}>
            {t("benefits.booking.party")}
          </label>
          <div className="stepper">
            <button
              type="button"
              className="stepper-button"
              data-step="-1"
              aria-label={t("benefits.booking.partyLess")}
              hidden
            >
              −
            </button>
            <input
              className="field-input"
              id={id("party")}
              type="number"
              inputMode="numeric"
              name="party"
              min={1}
              max={20}
              step={1}
              defaultValue={2}
              required
            />
            <button
              type="button"
              className="stepper-button"
              data-step="1"
              aria-label={t("benefits.booking.partyMore")}
              hidden
            >
              +
            </button>
          </div>
        </div>
      ) : null}
      <div className="field">
        <label className="label" htmlFor={id("note")}>
          {t("benefits.booking.note")}
        </label>
        <textarea
          className="field-input"
          id={id("note")}
          name="note"
          maxLength={300}
          rows={3}
          aria-describedby={id("note-hint")}
        />
        <p className="field-hint" id={id("note-hint")}>
          {t("benefits.booking.noteHint")}
        </p>
      </div>
      <p className="error" data-booking-error role="alert" hidden={!error}>
        {error ?? ""}
      </p>
      <p className="field-hint">{t("benefits.booking.opensMessage")}</p>
      <p className="field-hint">{t("benefits.booking.seesNumber")}</p>
      <p className="field-hint">
        {t(listedInExtras ? "benefits.booking.whereExtras" : "benefits.booking.whereBenefits")}
      </p>
      <WhatsAppButton type="submit" block label={t("benefits.booking.open")} />
    </form>
  );
}
