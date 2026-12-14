import type { GuestGuide } from "@guidesk/contracts";
import { chevron, copy, gift, Icon, phone, type IconData } from "@guidesk/ui";
import { BOOKING_ERRORS } from "../client/bookings.js";
import { BenefitsHomeCard } from "../components/benefits.js";
import { ItemList, sectionTitle } from "../components/content.js";
import { EmergencyAddress, HealthCenterCard, UrgentContact } from "../components/emergency.js";
import { AddressCard, BlockTiles, CheckInCard, InstallCard, WifiCell } from "../components/home.js";
import { guideChrome, Layout, type PageChrome } from "../components/layout.js";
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
  "benefits.duringStay",
  "benefits.codeSpelled",
  "benefits.qrLabel",
  "benefits.oneCode",
  "benefits.showAtTill",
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
 * Pages that show Benefits also carry its strings (spec 028).
 */
export function clientTexts(t: Translate, benefits = false): Record<string, string> {
  const keys = [
    ...(benefits ? BENEFITS_KEYS : []),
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
    "stay.title",
    "stay.dates",
    "stay.deviceTime",
    "notice.ended",
    "notice.deviceLimit",
    "offline.banner",
    "copy.copy",
    "copy.copied",
    "copy.field",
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
    "stay.deviceTime": { time: "{time}" },
    "offline.banner": { time: "{time}" },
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

/** Feature 023: a row in a rounded group, like iPhone Settings (icon, title, chevron). */
function Row({ href, icon, title }: { href: string; icon: IconData; title: string }) {
  return (
    <li>
      <a className="row" href={href}>
        <Icon data={icon} size={24} className="row-icon" />
        <span className="row-body">
          <span className="row-title">{title}</span>
          <Icon data={chevron} size={16} className="row-chevron" />
        </span>
      </a>
    </li>
  );
}

/** Feature 023 FR-007: the big "Copy password" button, shown by the script when it can copy. */
function CopyPassword({ password, t }: { password: string; t: Translate }) {
  return (
    <button
      type="button"
      className="button-primary button-block copy copy-password"
      data-copy={password}
      data-copied={t("wifi.copied")}
      hidden
    >
      <Icon data={copy} size={20} />
      <span>{t("wifi.copyPassword")}</span>
    </button>
  );
}

/** G1: the guide home (spec 026, FR-001): check-in card, Wi-Fi, «Cómo llegar», tiles, install. */
export function HomePage(input: GuidePageInput) {
  const { guide, t } = input;
  const href = (sectionId: string) => `/g/${guide.publicId}/${input.locale}/${sectionId}`;
  // FR-001: the zone sits under the name, over the photo when there is one.
  const zone = guide.zone ? <p className="zone">{guide.zone}</p> : null;
  return (
    <Layout
      {...input}
      title={t("meta.title", { property: guide.propertyName })}
      guide={guideChrome(input, "")}
      hero={Boolean(guide.cover)}
      tab="home"
      clientTexts={clientTexts(t, Boolean(guide.benefits))}
      credit={guide.credit}
      footer
    >
      {guide.cover ? (
        // Feature 016 FR-004 and 023: the cover fills the width, the name sits on a dark gradient.
        <div className="hero">
          <HeroImage photo={guide.cover} alt={guide.cover.alt} />
          <hgroup className="hero-text">
            <h1 className="title hero-title" id="page-title">
              {guide.propertyName}
            </h1>
            {zone}
          </hgroup>
        </div>
      ) : (
        <hgroup className="page-head">
          <h1 className="title" id="page-title">
            {guide.propertyName}
          </h1>
          {zone}
        </hgroup>
      )}
      <section id="stay-card" className="card stay-card" hidden aria-live="polite" />
      {/* UI plan G1: from 48rem the check-in card is on the left, Wi-Fi and «Cómo llegar» on the
          right (guide.css); on phones the three stack. */}
      <div className="arrival">
        <CheckInCard
          guide={guide}
          stepsHref={guide.checkIn.stepsSectionId ? href(guide.checkIn.stepsSectionId) : null}
          t={t}
        />
        <div className="arrival-side">
          <WifiCell guide={guide} t={t} />
          <AddressCard guide={guide} mapsKey={input.mapsKey ?? null} t={t} />
        </div>
      </div>
      {/* UI plan G8: the page script shows this outside a stay (property link, or after it). */}
      <p id="out-of-stay" className="muted out-of-stay" hidden>
        {t("home.outOfStay")}
      </p>
      <BenefitsHomeCard guide={guide} t={t} locale={input.locale} />
      <BlockTiles guide={guide} hrefOf={href} t={t} />
      {guide.extras.visible ? (
        <ul className="group">
          <Row
            href={`/g/${guide.publicId}/${input.locale}/extras`}
            icon={gift}
            title={t("extras.tile")}
          />
        </ul>
      ) : null}
      <InstallCard t={t} />
    </Layout>
  );
}

/** G-02 and G-03: one section, with a large title and the host's items as cards. */
/** A full-width photo under a hero title: the small variant first, the large one on wide screens. */
function HeroImage({
  photo,
  alt,
}: {
  photo: { url: string; smallUrl: string | null; width: number | null; height: number | null };
  alt: string;
}) {
  return (
    <img
      className="cover"
      src={photo.smallUrl ?? photo.url}
      srcSet={photo.smallUrl ? `${photo.smallUrl} 640w, ${photo.url} 1600w` : undefined}
      sizes="(max-width: 48rem) 100vw, 48rem"
      alt={alt}
      width={photo.width ?? 1600}
      height={photo.height ?? 900}
      fetchPriority="high"
      decoding="async"
    />
  );
}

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
      hero={Boolean(section.cover)}
      clientTexts={clientTexts(t)}
      credit={guide.credit}
    >
      {section.cover ? (
        // Spec 032b R2: the block's photo, decorative (the title names the block).
        <div className="hero">
          <HeroImage photo={section.cover} alt="" />
          <h1 className="title hero-text hero-title" id="page-title">
            {title}
          </h1>
        </div>
      ) : (
        <h1 className="title" id="page-title">
          {title}
        </h1>
      )}
      {section.kind === "wifi" && guide.wifi.password ? (
        <CopyPassword password={guide.wifi.password} t={t} />
      ) : null}
      <ItemList items={section.items} guide={guide} sectionTitle={title} t={t} eager />
      {/* Spec 026: the chat sheet opens from here once the page script runs (no chat without it). */}
      <p className="section-ask" hidden data-ask-link>
        <button type="button" className="button-secondary">
          {t("item.ask")}
        </button>
      </p>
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
