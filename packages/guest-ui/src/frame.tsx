import type { ReactNode } from "react";
import type { GuestGuide } from "@guidesk/contracts";
import {
  BrandMark,
  chat,
  check,
  chevronDown,
  chevronLeft,
  gift,
  globe,
  house,
  Icon,
  phone,
  qr,
} from "@guidesk/ui";
import type { GuestLocale, Translate } from "./i18n.js";
import { useGuestView } from "./view-state.js";

/** Feature 016: the cover as the link-preview image, absolute on the guide's origin. */
function coverPreview(cover: { url: string } | null, guideUrl: string | undefined): string | null {
  return cover && guideUrl ? `${guideUrl}${cover.url}` : null;
}

/** One guide language in the header's language menu (feature 023 FR-004). */
interface ChromeLanguage {
  code: GuestLocale;
  href: string;
  current: boolean;
}

export interface GuideChrome {
  publicId: string;
  propertyName: string;
  homeHref: string;
  emergencyHref: string;
  /** Every language of the guide, the current one first-class; one language hides the menu. */
  languages: ChromeLanguage[];
  /** Feature 023 FR-005: tab bar destinations; null when the property has none to show. */
  extrasHref: string | null;
  /** Spec 028 FR-010: null where the property's zone has no Benefits. */
  benefitsHref: string | null;
  /** Spec 040 FR-H05: the chat only for a stay session; the house link alone has none. */
  chat: boolean;
  /** ADR-0017: after the stay window there is no Inicio tab, only Beneficios. */
  homeTab: boolean;
  /** Feature 016 FR-006: the cover, as an absolute URL, replaces the branded preview image. */
  previewImage?: string | null;
}

/** The header, menu, and tab bar data every guide page shares; `path` follows the locale. */
export function guideChrome(
  input: { guide: GuestGuide; locale: GuestLocale; guideUrl?: string },
  path: string,
): GuideChrome {
  const { guide, locale } = input;
  const base = `/g/${guide.publicId}`;
  return {
    publicId: guide.publicId,
    propertyName: guide.propertyName,
    homeHref: `${base}/${locale}`,
    emergencyHref: `${base}/${locale}/emergency`,
    languages: guide.languages.map((code) => ({
      code: code as GuestLocale,
      href: `${base}/${code}${path}`,
      current: code === locale,
    })),
    extrasHref: guide.extras.visible ? `${base}/${locale}/extras` : null,
    benefitsHref: guide.benefits ? `${base}/${locale}/benefits` : null,
    chat: guide.access === "stay",
    homeTab: guide.access !== "benefits",
    previewImage: coverPreview(guide.cover, input.guideUrl),
  };
}

export type GuestTab = "home" | "benefits" | "extras";

type ChatAssets = { script: string; style: string } | undefined;

/**
 * Spec 026 FR-010 and spec 028 FR-010: Inicio, Beneficios (where the zone has it), Extras (when
 * visible) and Chat (the chat button the script reveals; the preview shows it, inert). The phone
 * draws them as the bottom tab bar; spec 036b FR-008 draws them in the top bar from 1024 px.
 */
function Destinations({
  guide,
  tab,
  chatAssets,
  t,
  className,
  size,
}: {
  guide: GuideChrome;
  tab?: GuestTab | undefined;
  chatAssets: ChatAssets;
  t: Translate;
  className: string;
  size: number;
}) {
  const view = useGuestView();
  const current = (name: GuestTab) => (tab === name ? "page" : undefined);
  return (
    <>
      {guide.homeTab ? (
        <a className={className} href={guide.homeHref} aria-current={current("home")}>
          <Icon data={house} size={size} />
          <span data-label={t("tabs.home")}>{t("tabs.home")}</span>
        </a>
      ) : null}
      {guide.benefitsHref ? (
        <a className={className} href={guide.benefitsHref} aria-current={current("benefits")}>
          <Icon data={qr} size={size} />
          <span data-label={t("tabs.benefits")}>{t("tabs.benefits")}</span>
        </a>
      ) : null}
      {guide.extrasHref ? (
        <a className={className} href={guide.extrasHref} aria-current={current("extras")}>
          <Icon data={gift} size={size} />
          <span data-label={t("tabs.extras")}>{t("tabs.extras")}</span>
        </a>
      ) : null}
      {/* Hidden until the page script runs: without scripts there is no chat (edge cases). */}
      {guide.chat ? (
        <button
          type="button"
          className={`${className} ${className}-ask`}
          hidden={!view}
          data-ask=""
          data-chat-script={chatAssets?.script}
          data-chat-style={chatAssets?.style}
        >
          <Icon data={chat} size={size} />
          <span data-label={t("tabs.chat")}>{t("tabs.chat")}</span>
        </button>
      ) : null}
    </>
  );
}

/**
 * Feature 023 FR-003, FR-004: the bar with back link, name, language and emergency. On a phone a
 * sub-page shows its back link and names itself; from 1024 px (spec 038 FR-005, FR-006) every page
 * shows the house's name, the destinations centred, and the back link moves over the page's title.
 */
function Bar({
  guide,
  back,
  pageTitle,
  hero,
  tab,
  chatAssets,
  t,
}: {
  guide: GuideChrome;
  back?: { href: string; label: string } | undefined;
  pageTitle?: string | undefined;
  hero?: boolean | undefined;
  tab?: GuestTab | undefined;
  chatAssets: ChatAssets;
  t: Translate;
}) {
  const current = guide.languages.find((language) => language.current);
  return (
    <header className={hero ? "bar bar-hero" : "bar"} id="bar">
      <div className="bar-row">
        {back ? (
          // Spec 038 FR-009: the chevron alone, with its full spoken name.
          <a className="bar-back" href={back.href}>
            <Icon data={chevronLeft} size={22} />
            <span className="visually-hidden">{back.label}</span>
          </a>
        ) : (
          <span className="bar-spacer" />
        )}
        {/* Spec 036b FR-027 (G-11): a phone's sub-page names the page; its h1 is the heading. */}
        {pageTitle ? (
          <span className="bar-name bar-page truncate-name" aria-hidden="true">
            {pageTitle}
          </span>
        ) : null}
        <a className="bar-name bar-house truncate-name" href={guide.homeHref}>
          {guide.propertyName}
        </a>
        <nav className="topnav" aria-label={t("tabs.label")}>
          <Destinations
            guide={guide}
            tab={tab}
            chatAssets={chatAssets}
            t={t}
            className="topnav-link"
            size={18}
          />
        </nav>
        <div className="bar-actions">
          {guide.languages.length > 1 && current ? (
            <>
              <button
                type="button"
                className="bar-button bar-lang"
                popoverTarget="lang-menu"
                // Spec 036b FR-029: the script follows the menu's toggle (popovers set no state).
                aria-expanded="false"
                // The name holds the «ES» the phone shows, outside brackets, which some voice
                // control and axe leave out (spec 038 FR-009; WCAG 2.5.3).
                aria-label={t("nav.languageButton", {
                  language: t(`languages.${current.code}`),
                  code: current.code.toUpperCase(),
                })}
              >
                <Icon data={globe} size={17} />
                <span className="bar-lang-name" lang={current.code}>
                  {t(`languages.${current.code}`)}
                </span>
                <span className="bar-lang-code">{current.code.toUpperCase()}</span>
                <Icon data={chevronDown} size={14} className="bar-caret" />
              </button>
              <div id="lang-menu" popover="auto" className="menu">
                <p className="menu-title">{t("nav.language")}</p>
                <ul>
                  {guide.languages.map((language) =>
                    language.current ? (
                      <li key={language.code}>
                        <span className="menu-item" aria-current="true" lang={language.code}>
                          {t(`languages.${language.code}`)}
                          <Icon data={check} size={18} className="menu-check" />
                        </span>
                      </li>
                    ) : (
                      <li key={language.code}>
                        <a
                          className="menu-item"
                          href={language.href}
                          hrefLang={language.code}
                          lang={language.code}
                          data-switch-locale={language.code}
                        >
                          {t(`languages.${language.code}`)}
                        </a>
                      </li>
                    ),
                  )}
                </ul>
              </div>
            </>
          ) : null}
          <a className="bar-button bar-emergency" href={guide.emergencyHref}>
            <Icon data={phone} size={17} />
            <span>{t("nav.emergency")}</span>
          </a>
        </div>
      </div>
    </header>
  );
}

/** The phone's bottom tab bar (spec 026 FR-010); hidden from 1024 px, where the bar has them. */
function TabBar({
  guide,
  tab,
  chatAssets,
  t,
}: {
  guide: GuideChrome;
  tab?: GuestTab | undefined;
  chatAssets: ChatAssets;
  t: Translate;
}) {
  return (
    <nav className="tabbar" aria-label={t("tabs.label")}>
      <Destinations
        guide={guide}
        tab={tab}
        chatAssets={chatAssets}
        t={t}
        className="tab"
        size={24}
      />
    </nav>
  );
}

export interface GuestFrameProps {
  t: Translate;
  locale: GuestLocale;
  /** Guide pages: the public ID and links. */
  guide?: GuideChrome | undefined;
  /** Where a sub-page goes back to: in the bar on a phone, over its title from 1024 px (038). */
  back?: { href: string; label: string } | undefined;
  /** Spec 036b FR-027: a sub-page's title, in a phone's bar in place of the house's name. */
  pageTitle?: string | undefined;
  /** Feature 023: the home's cover carries the large title, so the bar starts see-through. */
  hero?: boolean | undefined;
  /** Feature 023: the tab bar entry for this page. */
  tab?: GuestTab | undefined;
  /** Feature 005: the chat's lazily loaded script and style (the guide's hashed assets). */
  chatAssets?: { script: string; style: string } | undefined;
  /** Feature 014 FR-010: the privacy policy on the portal, in the page's language. */
  privacyHref?: string | undefined;
  /** Feature 015: the portal origin, for the credit link. */
  portalUrl?: string | undefined;
  /** Feature 015 FR-022: the "Made with Guidesk" credit (Free-plan guides). */
  credit?: boolean | undefined;
  /** Feature 015 FR-021: status pages end with the small Guidesk mark. */
  mark?: boolean | undefined;
  /** Feature 023 FR-002: the home ends with privacy and the credit on one line. */
  footer?: boolean | undefined;
  children: ReactNode;
}

/**
 * The page inside `<body>` (spec 032c R1): skip link, bar, banners, main with its footer, and the
 * tab bar. The guide wraps it in its document shell; the host's preview renders it into a frame.
 */
export function GuestFrame({
  t,
  locale,
  guide,
  back,
  pageTitle,
  hero,
  tab,
  chatAssets,
  privacyHref,
  portalUrl,
  credit,
  mark,
  footer,
  children,
}: GuestFrameProps) {
  const ended = useGuestView()?.state === "ended";
  return (
    <>
      <a className="skip" href="#main">
        {t("nav.skip")}
      </a>
      {guide ? (
        <Bar
          guide={guide}
          back={back}
          pageTitle={pageTitle}
          hero={hero}
          tab={tab}
          chatAssets={chatAssets}
          t={t}
        />
      ) : null}
      <div id="offline-banner" className="banner" role="status" hidden />
      {/* The guide's script fills the notice. The preview's view outside a stay shows the one an
          ended stay link gives (032c staging F2). */}
      <div id="notice" className="banner banner-notice" role="status" hidden={!ended}>
        {ended ? t("notice.ended") : null}
      </div>
      {/* Spec 026 SC-006: Copiar announces «Copiado» here. */}
      <p id="copy-status" className="visually-hidden" aria-live="polite" />
      <main id="main" className={hero ? "main main-hero" : "main"}>
        {back ? (
          <a className="crumb" href={back.href}>
            <Icon data={chevronLeft} size={20} />
            {back.label}
          </a>
        ) : null}
        {children}
        {footer && (privacyHref || (credit && portalUrl)) ? (
          <p className="foot">
            {privacyHref ? (
              <a href={privacyHref} target="_blank" rel="noopener" className="privacy-link">
                {t("privacy.link")}
              </a>
            ) : null}
            {privacyHref && credit && portalUrl ? <span aria-hidden="true">·</span> : null}
            {credit && portalUrl ? (
              <a href={`${portalUrl}/${locale}`} target="_blank" rel="noopener" className="credit">
                <BrandMark size={14} />
                {t("credit")}
              </a>
            ) : null}
          </p>
        ) : null}
        {mark ? (
          <p className="status-mark">
            <BrandMark size={18} />
            Guidesk
          </p>
        ) : null}
      </main>
      {guide ? <TabBar guide={guide} tab={tab} chatAssets={chatAssets} t={t} /> : null}
    </>
  );
}
