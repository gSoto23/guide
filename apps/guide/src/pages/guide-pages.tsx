import type { ReactNode } from "react";
import type { GuestGuide } from "@guidesk/contracts";
import {
  chevron,
  close,
  compass,
  copy,
  gift,
  Icon,
  phone,
  pin,
  sectionIcon,
  type IconData,
} from "@guidesk/ui";
import { Item, mapLinks, sectionTitle } from "../components/content.js";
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

/** Strings the browser script shows (contracts/guide-web.md); it ships no catalog of its own. */
export function clientTexts(t: Translate): Record<string, string> {
  const keys = [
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
    "chat.host",
    "chat.source",
    "chat.emergencyTitle",
    "chat.call",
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
    "chat.title": { property: "{property}" },
    "chat.intro": { property: "{property}", host: "{host}" },
    "chat.introNoHost": { property: "{property}" },
    "chat.introEmergency": { number: "{number}" },
    "chat.counter": { count: "{count}" },
    "chat.host": { name: "{name}" },
    "chat.call": { number: "{number}" },
    "chat.paused": { minutes: "{minutes}" },
  };
  for (const key of keys) texts[key] = t(key, raw[key]);
  return texts;
}

export interface GuidePageInput extends PageChrome {
  guide: GuestGuide;
}

type Section = GuestGuide["sections"][number];

function sectionHref(input: GuidePageInput, section: Section): string {
  return `/g/${input.guide.publicId}/${input.locale}/${section.id}`;
}

/** Feature 023: a row in a rounded group, like iPhone Settings (icon, title, detail, chevron). */
function Row({
  href,
  icon,
  title,
  detail,
  sheet,
  danger,
  external,
}: {
  href: string;
  icon?: IconData;
  title: string;
  detail?: string | null;
  sheet?: string;
  danger?: boolean;
  external?: boolean;
}) {
  return (
    <li>
      <a
        className={danger ? "row row-danger" : "row"}
        href={href}
        data-sheet={sheet}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {icon ? <Icon data={icon} size={24} className="row-icon" /> : null}
        <span className="row-body">
          <span className="row-title">{title}</span>
          {detail ? <span className="row-detail">{detail}</span> : null}
          {danger ? null : <Icon data={chevron} size={16} className="row-chevron" />}
        </span>
      </a>
    </li>
  );
}

/** Feature 023 FR-006: a bottom sheet the page script opens; its trigger links work without it. */
function Sheet({
  id,
  title,
  t,
  children,
}: {
  id: string;
  title: string;
  t: Translate;
  children: ReactNode;
}) {
  return (
    <dialog className="sheet" id={id} aria-labelledby={`${id}-title`}>
      <div className="sheet-grabber" aria-hidden="true" />
      <div className="sheet-head">
        <span className="sheet-spacer" />
        <h2 className="sheet-title" id={`${id}-title`}>
          {title}
        </h2>
        <button type="button" className="sheet-close" data-close aria-label={t("sheet.close")}>
          <Icon data={close} size={14} />
        </button>
      </div>
      <div className="sheet-body">{children}</div>
    </dialog>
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

/** The map apps for an address, as grouped rows (feature 023: Apple Maps, Google Maps, Waze). */
function MapRows({ address, t }: { address: string; t: Translate }) {
  return (
    <>
      {mapLinks(address).map((link) => (
        <Row key={link.app} href={link.href} title={t(`maps.${link.app}`)} external />
      ))}
    </>
  );
}

interface QuickAction {
  key: string;
  href: string;
  icon: IconData;
  sheet?: string;
}

/** Feature 023 FR-002: up to four round shortcuts, from the sections the guide has. */
function quickActions(input: GuidePageInput): QuickAction[] {
  const { guide } = input;
  const of = (kind: string) => guide.sections.find((section) => section.kind === kind);
  const actions: QuickAction[] = [];
  const wifiSection = of("wifi");
  if (wifiSection) {
    actions.push({
      key: "wifi",
      href: sectionHref(input, wifiSection),
      icon: sectionIcon("wifi"),
      sheet: "sheet-wifi",
    });
  }
  const arrival = of("arrival");
  if (arrival) {
    actions.push({
      key: "arrival",
      href: sectionHref(input, arrival),
      icon: sectionIcon("arrival"),
    });
  }
  if (guide.facts.address) {
    actions.push({ key: "directions", href: "#address", icon: pin, sheet: "sheet-directions" });
  }
  for (const kind of ["checkout", "house_rules"]) {
    const section = of(kind);
    if (section)
      actions.push({ key: kind, href: sectionHref(input, section), icon: sectionIcon(kind) });
  }
  return actions.slice(0, 4);
}

/** A row's detail: the check-in and checkout times next to their sections. */
function detailOf(guide: GuestGuide, section: Section): string | null {
  if (section.kind === "arrival") return guide.facts.checkInTime;
  if (section.kind === "checkout") return guide.facts.checkoutTime;
  return null;
}

/** G-01: the guide home (feature 023 layout). */
export function HomePage(input: GuidePageInput) {
  const { guide, t } = input;
  const quick = quickActions(input);
  const wifiSection = guide.sections.find((section) => section.kind === "wifi");
  const listed = guide.sections.filter((section) => section.kind !== "emergency");
  return (
    <Layout
      {...input}
      title={t("meta.title", { property: guide.propertyName })}
      guide={guideChrome(input, "")}
      hero={Boolean(guide.cover)}
      tab="home"
      clientTexts={clientTexts(t)}
      credit={guide.credit}
      footer
    >
      {guide.cover ? (
        // Feature 016 FR-004 and 023: the cover fills the width, the name sits on a dark gradient.
        <div className="hero">
          <img
            className="cover"
            src={guide.cover.smallUrl ?? guide.cover.url}
            srcSet={
              guide.cover.smallUrl
                ? `${guide.cover.smallUrl} 640w, ${guide.cover.url} 1600w`
                : undefined
            }
            sizes="(max-width: 48rem) 100vw, 48rem"
            alt={guide.cover.alt}
            width={guide.cover.width ?? 1600}
            height={guide.cover.height ?? 900}
            fetchPriority="high"
            decoding="async"
          />
          <h1 className="title hero-title" id="page-title">
            {guide.propertyName}
          </h1>
        </div>
      ) : (
        <h1 className="title" id="page-title">
          {guide.propertyName}
        </h1>
      )}
      <p className="lead">{t("home.intro")}</p>
      <section id="stay-card" className="card stay-card" hidden aria-live="polite" />
      {guide.facts.checkInTime || guide.facts.checkoutTime ? (
        <dl className="times">
          {guide.facts.checkInTime ? (
            <div>
              <dt>{t("facts.checkIn")}</dt>
              <dd>{t("facts.from", { time: guide.facts.checkInTime })}</dd>
            </div>
          ) : null}
          {guide.facts.checkoutTime ? (
            <div>
              <dt>{t("facts.checkout")}</dt>
              <dd>{t("facts.until", { time: guide.facts.checkoutTime })}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {quick.length >= 2 ? (
        <ul className="quick" aria-label={t("home.quick")}>
          {quick.map((action) => (
            <li key={action.key}>
              <a className="quick-action" href={action.href} data-sheet={action.sheet}>
                <span className="quick-icon">
                  <Icon data={action.icon} size={24} />
                </span>
                <span className="quick-label">{t(`quick.${action.key}`)}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      <section aria-labelledby="sections-title">
        <h2 className="group-title" id="sections-title">
          {t("home.sections")}
        </h2>
        <ul className="group">
          {listed.map((section) => (
            <Row
              key={section.id}
              href={sectionHref(input, section)}
              icon={sectionIcon(section.kind)}
              title={sectionTitle(section, t)}
              detail={detailOf(guide, section)}
              sheet={section.kind === "wifi" ? "sheet-wifi" : undefined}
            />
          ))}
        </ul>
      </section>
      {guide.extras.visible || guide.explore.visible ? (
        <section aria-labelledby="more-title">
          <h2 className="visually-hidden" id="more-title">
            {t("home.more")}
          </h2>
          <ul className="group">
            {guide.extras.visible ? (
              <Row
                href={`/g/${guide.publicId}/${input.locale}/extras`}
                icon={gift}
                title={t("extras.tile")}
              />
            ) : null}
            {guide.explore.visible ? (
              <Row
                href={`/g/${guide.publicId}/${input.locale}/explore`}
                icon={compass}
                title={t("explore.tile")}
              />
            ) : null}
          </ul>
        </section>
      ) : null}
      {guide.facts.address ? (
        <section id="address" aria-labelledby="address-title">
          <h2 className="group-title" id="address-title">
            {t("facts.address")}
          </h2>
          <ul className="group">
            <li className="cell">{guide.facts.address}</li>
            <MapRows address={guide.facts.address} t={t} />
          </ul>
        </section>
      ) : null}
      <ul className="group">
        <Row
          href={`/g/${guide.publicId}/${input.locale}/emergency`}
          icon={phone}
          title={t("nav.emergency")}
          danger
        />
      </ul>
      {wifiSection ? (
        <Sheet id="sheet-wifi" title={sectionTitle(wifiSection, t)} t={t}>
          {guide.wifi.password ? <CopyPassword password={guide.wifi.password} t={t} /> : null}
          <div className="items">
            {wifiSection.items.map((item) => (
              <Item
                key={item.id}
                item={item}
                guide={guide}
                sectionTitle={sectionTitle(wifiSection, t)}
                t={t}
                eager={false}
              />
            ))}
          </div>
        </Sheet>
      ) : null}
      {guide.facts.address ? (
        <Sheet id="sheet-directions" title={t("quick.directions")} t={t}>
          <p className="sheet-lead">{guide.facts.address}</p>
          <ul className="group">
            <MapRows address={guide.facts.address} t={t} />
          </ul>
        </Sheet>
      ) : null}
    </Layout>
  );
}

/** G-02 and G-03: one section, with a large title and the host's items as cards. */
export function SectionPage(input: GuidePageInput & { sectionId: string }) {
  const { guide, t } = input;
  const section = guide.sections.find((candidate) => candidate.id === input.sectionId)!;
  const title = sectionTitle(section, t);
  let firstMedia = true;
  return (
    <Layout
      {...input}
      title={`${title} · ${guide.propertyName}`}
      guide={guideChrome(input, `/${section.id}`)}
      back={{ href: `/g/${guide.publicId}/${input.locale}`, label: t("nav.home") }}
      clientTexts={clientTexts(t)}
      credit={guide.credit}
    >
      <h1 className="title" id="page-title">
        {title}
      </h1>
      {section.kind === "wifi" && guide.wifi.password ? (
        <CopyPassword password={guide.wifi.password} t={t} />
      ) : null}
      <div className="items">
        {section.items.map((item) => {
          const eager = firstMedia && (item.kind === "image" || item.kind === "video");
          if (eager) firstMedia = false;
          return (
            <Item
              key={item.id}
              item={item}
              guide={guide}
              sectionTitle={title}
              t={t}
              eager={eager}
            />
          );
        })}
      </div>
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
      {section ? (
        <section>
          <h2 className="group-title">{t("emergency.hostSection")}</h2>
          <div className="items">
            {section.items.map((item) => (
              <Item
                key={item.id}
                item={item}
                guide={guide}
                sectionTitle={t("emergency.title")}
                t={t}
                eager={false}
              />
            ))}
          </div>
        </section>
      ) : null}
    </Layout>
  );
}
