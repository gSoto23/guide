import type { GuestGuide } from "@guidesk/contracts";
import {
  ArrivalParts,
  EmergencyAddress,
  GuestHome,
  GuestSection,
  guideChrome,
  HealthCenterCard,
  ItemList,
  sectionTitle,
  UrgentContact,
} from "@guidesk/guest-ui";
import { Icon, phone } from "@guidesk/ui";
import { BOOKING_ERRORS } from "../client/bookings.js";
import { Layout, type PageChrome } from "../components/layout.js";
import type { Translate } from "../i18n.js";

/** Suggested-question keys the API may return (domain `suggestionKeys`). */
const CHAT_SUGGESTIONS = [
  "arrival",
  "wifi",
  "checkout",
  "house_rules",
  "parking",
  "appliances",
  "local_recommendations",
  "amenities",
];

/** Spec 028: the Benefits strings the page script fills on the stay link. */
const BENEFITS_KEYS = [
  "benefits.validUntil",
  "benefits.expired",
  "benefits.codeLater",
  "benefits.codeSpelled",
  "benefits.qrLabel",
  "benefits.redeemBefore",
  "benefits.pointsOne",
  "benefits.pointsOther",
  "benefits.youHaveOne",
  "benefits.youHaveOther",
  "benefits.missingPoints",
  "benefits.purchase",
  "benefits.redemption",
  "benefits.correction",
  "benefits.missingSent",
  "benefits.missingTooMany",
  "benefits.missingLimit",
  "benefits.missingExpired",
  "benefits.missingExample",
  "benefits.missingError",
  "benefits.errors.business_required",
  "benefits.errors.date_required",
  "benefits.errors.business_not_in_network",
  "benefits.errors.date_outside_code",
  "benefits.errors.date_in_future",
  "benefits.errors.amount_out_of_range",
  "benefits.errors.note_too_long",
  // Spec 030: the booking form's texts.
  "benefits.booking.until",
  "benefits.booking.noDays",
  "benefits.booking.noTimes",
  ...BOOKING_ERRORS.map((code) => `benefits.booking.errors.${code}`),
  "benefits.booking.errors.offline",
  "benefits.booking.errors.generic",
];

/**
 * Strings the browser script shows (contracts/guide-web.md); it ships no catalog of its own.
 * Pages that show Benefits also carry its strings (spec 028), and a page may add its own (`extra`).
 */
export function clientTexts(
  t: Translate,
  benefits = false,
  extra: readonly string[] = [],
): Record<string, string> {
  const keys = [
    ...(benefits ? BENEFITS_KEYS : []),
    ...extra,
    "locked.public",
    "locked.fallback",
    "locked.before",
    "locked.ended",
    "locked.offline",
    "locked.show",
    "locked.showing",
    "locked.error",
    "locked.viewed",
    "locked.cookies",
    "locked.spelled",
    "verify.title",
    "verify.body",
    "verify.label",
    "verify.submit",
    "verify.cancel",
    "verify.wrong",
    "verify.locked",
    "stay.dates",
    "stay.in",
    "stay.out",
    "stay.inFrom",
    "stay.outBy",
    "stay.deviceTime",
    "notice.ended",
    "notice.benefitsOnly",
    "notice.inactive",
    "notice.deviceLimit",
    "offline.banner",
    "copy.copy",
    "copy.copied",
    "copy.field",
    // Spec 044 FR-C02: what the share sheet says once the script has asked for the link.
    "share.copied",
    "share.error",
    "share.gone",
    // Feature 005: the chat's texts (research R10); the chat script ships no catalog either.
    "chat.title",
    "chat.close",
    "chat.intro",
    // Feature 023: the sheet's header, one-line welcome, and details button.
    "chat.assistantName",
    "chat.welcome",
    "chat.info",
    "privacy.link",
    "chat.introNoHost",
    "chat.introEmergency",
    "chat.introPlatform",
    "chat.suggestionsTitle",
    ...CHAT_SUGGESTIONS.map((key) => `chat.suggestions.${key}`),
    "chat.label",
    "chat.placeholder",
    "chat.send",
    "chat.counter",
    "chat.typing",
    "chat.you",
    "chat.assistant",
    "chat.source",
    "chat.emergencyTitle",
    "chat.call",
    // Spec 026 US5 scenario 4: the emergency card also calls the host's urgent phone.
    "emergency.callHost",
    // Spec 026 (R3): the hand-off card under the reply.
    "chat.handoff.open",
    "chat.handoff.whatsapp",
    "chat.handoff.email",
    "chat.handoff.note",
    "chat.paused",
    "chat.tooLong",
    "chat.error",
    "chat.unavailable",
    "chat.loading",
    "chat.offline",
  ];
  const texts: Record<string, string> = {};
  // Placeholders stay as {name} for the script to fill.
  const raw: Record<string, Record<string, string>> = {
    "locked.before": { date: "{date}" },
    "locked.spelled": { characters: "{characters}" },
    "verify.wrong": { count: "{count}" },
    "verify.locked": { minutes: "{minutes}" },
    "stay.dates": { checkIn: "{checkIn}", checkout: "{checkout}" },
    "stay.inFrom": { time: "{time}" },
    "stay.outBy": { time: "{time}" },
    "stay.deviceTime": { time: "{time}" },
    "offline.banner": { time: "{time}" },
    "notice.benefitsOnly": { date: "{date}" },
    "copy.field": { field: "{field}" },
    "chat.title": { property: "{property}" },
    "chat.intro": { property: "{property}", host: "{host}" },
    "chat.introNoHost": { property: "{property}" },
    "chat.introEmergency": { number: "{number}" },
    "chat.counter": { count: "{count}" },
    "chat.call": { number: "{number}" },
    "chat.handoff.open": { channel: "{channel}" },
    "chat.paused": { minutes: "{minutes}" },
    "benefits.validUntil": { date: "{date}" },
    "benefits.expired": { date: "{date}" },
    "benefits.redeemBefore": { date: "{date}" },
    "benefits.codeSpelled": { characters: "{characters}" },
    "benefits.pointsOther": { count: "{count}" },
    "benefits.youHaveOther": { count: "{count}" },
    "benefits.missingPoints": { count: "{count}" },
    "benefits.booking.until": { date: "{date}" },
    "benefits.booking.errors.date_outside_code": { date: "{date}" },
  };
  for (const key of keys) texts[key] = t(key, raw[key]);
  return texts;
}

export interface GuidePageInput extends PageChrome {
  guide: GuestGuide;
  /** Spec 026: the stage's Google Maps key; null draws no map frame (FR-027). */
  mapsKey?: string | null;
}

/** Spec 040 FR-H01: what the reservation look says. */
const RESERVATION_KEYS = [
  "exchange.opening",
  "exchange.failed",
  "exchange.retry",
  "reservation.waiting",
  "reservation.notFound",
];

/**
 * G1: the guide home (spec 026, FR-001), its parts shared with the host's preview (032c R1). On the
 * house link alone it carries the reservation look's status (spec 040 FR-H01), shown at once when
 * the address had the reservation's code (`opening`), else only if the tab was still looking.
 */
export function HomePage(
  input: GuidePageInput & { opening?: boolean; stayGuide?: string | undefined },
) {
  const { guide, t, opening = false, stayGuide } = input;
  const house = guide.access === "house";
  return (
    <Layout
      {...input}
      title={t("meta.title", { property: guide.propertyName })}
      guide={guideChrome(input, "")}
      hero={Boolean(guide.cover)}
      tab="home"
      clientTexts={clientTexts(t, Boolean(guide.benefits), house ? RESERVATION_KEYS : [])}
      credit={guide.credit}
      footer
    >
      <GuestHome
        guide={guide}
        locale={input.locale}
        t={t}
        mapsKey={input.mapsKey ?? null}
        opening={opening}
      />
      {house ? (
        <section
          className="card"
          id="reservation"
          role="status"
          hidden={!opening}
          data-stay-guide={stayGuide}
        >
          <p className="lead" data-reservation-line="">
            {t("exchange.opening")}
          </p>
          {opening ? (
            <noscript>
              <p>{t("exchange.noscript")}</p>
            </noscript>
          ) : null}
        </section>
      ) : null}
    </Layout>
  );
}

/**
 * Spec 036b FR-036: the «Llegada» page, where the home's rows lead without the script and offline:
 * check-in, Wi-Fi and «Cómo llegar», with the same access rules as the home.
 */
export function ArrivalPage(input: GuidePageInput) {
  const { guide, t } = input;
  const home = `/g/${guide.publicId}/${input.locale}`;
  return (
    <Layout
      {...input}
      title={`${t("arrival.title")} · ${guide.propertyName}`}
      guide={guideChrome(input, "/arrival")}
      back={{ href: home, label: t("nav.home") }}
      pageTitle={t("arrival.title")}
      clientTexts={clientTexts(t)}
    >
      <h1 className="title" id="page-title">
        {t("arrival.title")}
      </h1>
      <ArrivalParts
        guide={guide}
        stepsHref={guide.checkIn.stepsSectionId ? `${home}/${guide.checkIn.stepsSectionId}` : null}
        mapsKey={input.mapsKey ?? null}
        t={t}
      />
    </Layout>
  );
}

/** G-02 and G-03: one section, with a large title and the host's items as cards. */
export function SectionPage(input: GuidePageInput & { sectionId: string }) {
  const { guide, t } = input;
  const section = guide.sections.find((candidate) => candidate.id === input.sectionId)!;
  const title = sectionTitle(section, t);
  return (
    <Layout
      {...input}
      title={`${title} · ${guide.propertyName}`}
      guide={guideChrome(input, `/${section.id}`)}
      back={{ href: `/g/${guide.publicId}/${input.locale}`, label: t("nav.home") }}
      pageTitle={title}
      hero={Boolean(section.cover)}
      clientTexts={clientTexts(t)}
      credit={guide.credit}
    >
      <GuestSection guide={guide} locale={input.locale} t={t} section={section} />
    </Layout>
  );
}

/** G-11: emergency, reachable from every page (the header's phone icon). */
export function EmergencyPage(input: GuidePageInput) {
  const { guide, t } = input;
  const section = guide.sections.find((candidate) => candidate.kind === "emergency");
  return (
    <Layout
      {...input}
      title={`${t("emergency.title")} · ${guide.propertyName}`}
      guide={guideChrome(input, "/emergency")}
      back={{ href: `/g/${guide.publicId}/${input.locale}`, label: t("nav.home") }}
      pageTitle={t("emergency.title")}
      clientTexts={clientTexts(t)}
    >
      <h1 className="title" id="page-title">
        {t("emergency.title")}
      </h1>
      {guide.emergencyNumber ? (
        <section className="card emergency-number">
          <h2 className="card-title">{t("emergency.number")}</h2>
          <a className="button-danger button-block" href={`tel:${guide.emergencyNumber}`}>
            <Icon data={phone} />
            {t("emergency.call", { number: guide.emergencyNumber })}
          </a>
        </section>
      ) : null}
      <EmergencyAddress guide={guide} t={t} />
      <HealthCenterCard guide={guide} t={t} />
      <UrgentContact guide={guide} t={t} />
      {section ? (
        <section>
          <h2 className="group-title">{t("emergency.hostSection")}</h2>
          <ItemList
            items={section.items}
            guide={guide}
            sectionTitle={t("emergency.title")}
            t={t}
            eager={false}
          />
        </section>
      ) : null}
    </Layout>
  );
}
