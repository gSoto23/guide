import type { GuestBenefitsBusiness } from "@guidesk/contracts";
import { BookingForm } from "../components/booking.js";
import { BenefitsCode } from "@guidesk/guest-ui";
import { Layout } from "../components/layout.js";
import { bookingErrorText } from "../client/bookings.js";
import { benefitsBase, chrome, DemoBookingNote } from "./benefits-pages.js";
import type { GuidePageInput } from "./guide-pages.js";

/**
 * G9 Reservar en un comercio (spec 030 US1, FR-003 to FR-005, FR-009): the booking sheet's page
 * without script. It is the property link's view and shared-cacheable; the stay link's script fills
 * the code, narrows the dates and times, and shows the stay-link note on the property link. After a
 * refused form post the API sends the guest back here with `?error={code}` (and `&until=` for a date
 * outside the code), shown as text.
 */
export function BookingPage(
  input: GuidePageInput & {
    business: GuestBenefitsBusiness & { booking: NonNullable<GuestBenefitsBusiness["booking"]> };
    error: string | null;
    until: string | null;
  },
) {
  const { guide, t, locale, business } = input;
  const back = `${benefitsBase(guide, locale)}/${business.id}`;
  const title = t("benefits.booking.title", { business: business.name });
  const error = input.error ? bookingErrorText(input.error, input.until, locale, t) : null;
  return (
    <Layout
      {...chrome(input, `/${business.id}/book`, title, back)}
      back={{ href: back, label: business.name }}
      referrer="same-origin"
    >
      <hgroup className="page-head">
        <h1 className="title" id="page-title">
          {title}
        </h1>
        <p className="muted">{t("benefits.booking.subtitle")}</p>
      </hgroup>
      <section className="card offer-callout" aria-labelledby="booking-offer">
        <h2 className="card-title" id="booking-offer">
          {t("benefits.yourDiscount")}
        </h2>
        <p className="business-offer">{business.offer.text}</p>
        <BenefitsCode code={business.propertyLinkCode} t={t} locale={locale} variant="compact" />
      </section>
      {business.booking.demo ? (
        <DemoBookingNote t={t} />
      ) : (
        <>
          <p className="muted" data-booking-stay-only hidden>
            {t("benefits.booking.stayLinkOnly")}
          </p>
          <p className="muted" data-booking-inactive hidden>
            {t("benefits.booking.errors.code_not_valid")}
          </p>
          <div data-booking-open>
            <BookingForm
              business={business}
              booking={business.booking}
              publicId={guide.publicId}
              locale={locale}
              t={t}
              idPrefix="booking"
              listedInExtras={guide.extras.visible}
              error={error}
            />
          </div>
        </>
      )}
    </Layout>
  );
}
