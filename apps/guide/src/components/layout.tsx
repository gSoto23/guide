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
import type { Assets } from "../assets.js";
import type { GuestLocale, Translate } from "../i18n.js";

export interface PageChrome {
  t: Translate;
  locale: GuestLocale;
  assets: Assets;
  /** Feature 014 FR-010: the privacy policy on the portal, in the page's language. */
  privacyHref?: string;
  /** Feature 015: the portal origin, for the credit link and the link-preview image. */
  portalUrl?: string;
  /** Feature 016: the guide's origin, for an absolute cover preview image. */
  guideUrl?: string;
}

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
  /** Feature 016 FR-006: the cover, as an absolute URL, replaces the branded preview image. */
  previewImage?: string | null;
}

/** The header, menu, and tab bar data every guide page shares; `path` follows the locale. */
export function guideChrome(input: PageChrome & { guide: GuestGuide }, path: string): GuideChrome {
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
    previewImage: coverPreview(guide.cover, input.guideUrl),
  };
}

type Tab = "home" | "benefits" | "extras";

interface LayoutProps extends PageChrome {
  title: string;
  /** Guide pages: the public ID, links, and the client texts. */
  guide?: GuideChrome;
  /** Feature 023: the iOS back link in the header ("‹ Home"). */
  back?: { href: string; label: string };
  /** Feature 023: the home's cover carries the large title, so the bar starts see-through. */
  hero?: boolean;
  /** Feature 023: the tab bar entry for this page. */
  tab?: Tab;
  /** Strings the browser script needs, as a JSON data block (never executed; CSP-safe). */
  clientTexts?: Record<string, string>;
  /** Feature 015 FR-022: the "Made with Guidesk" credit (Free-plan guides). */
  credit?: boolean;
  /** Feature 015 FR-023: link-preview title; guide pages use the property name. */
  previewTitle?: string;
  /** Feature 015 FR-021: status pages end with the small Guidesk mark. */
  mark?: boolean;
  /** Feature 023 FR-002: the home ends with privacy and the credit on one line. */
  footer?: boolean;
  /** Spec 030 (research D16): pages with the booking form send the referrer to their own origin. */
  referrer?: "same-origin";
  children: ReactNode;
}

/** JSON for a data block: `<` escaped so the block can never close early. */
function jsonBlock(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** Feature 023 FR-003, FR-004: the translucent bar with back link, name, language, emergency. */
function Bar({
  guide,
  back,
  hero,
  t,
}: {
  guide: GuideChrome;
  back?: { href: string; label: string };
  hero?: boolean;
  t: Translate;
}) {
  const current = guide.languages.find((language) => language.current);
  return (
    <header className={hero ? "bar bar-hero" : "bar"} id="bar">
      <div className="bar-row">
        {back ? (
          <a className="bar-back" href={back.href}>
            <Icon data={chevronLeft} size={22} />
            <span>{back.label}</span>
          </a>
        ) : (
          <span className="bar-spacer" />
        )}
        <a className="bar-name truncate-name" href={guide.homeHref}>
          {guide.propertyName}
        </a>
        <div className="bar-actions">
          {guide.languages.length > 1 && current ? (
            <>
              <button
                type="button"
                className="bar-button bar-lang"
                popoverTarget="lang-menu"
                aria-label={t("nav.languageButton", { language: t(`languages.${current.code}`) })}
              >
                <Icon data={globe} size={17} />
                <span lang={current.code}>{t(`languages.${current.code}`)}</span>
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
          <a
            className="bar-button bar-emergency"
            href={guide.emergencyHref}
            aria-label={t("nav.emergency")}
          >
            <Icon data={phone} size={19} />
          </a>
        </div>
      </div>
    </header>
  );
}

/**
 * Spec 026 FR-010 and spec 028 FR-010: Inicio, Benefits (where the zone has it), Extras (when
 * visible) and Chat (the chat button the script reveals).
 */
function TabBar({
  guide,
  tab,
  assets,
  t,
}: {
  guide: GuideChrome;
  tab?: Tab;
  assets: Assets;
  t: Translate;
}) {
  const current = (name: Tab) => (tab === name ? "page" : undefined);
  return (
    <nav className="tabbar" aria-label={t("tabs.label")}>
      <a className="tab" href={guide.homeHref} aria-current={current("home")}>
        <Icon data={house} size={24} />
        <span>{t("tabs.home")}</span>
      </a>
      {guide.benefitsHref ? (
        <a className="tab" href={guide.benefitsHref} aria-current={current("benefits")}>
          <Icon data={qr} size={24} />
          <span>{t("tabs.benefits")}</span>
        </a>
      ) : null}
      {guide.extrasHref ? (
        <a className="tab" href={guide.extrasHref} aria-current={current("extras")}>
          <Icon data={gift} size={24} />
          <span>{t("tabs.extras")}</span>
        </a>
      ) : null}
      {/* Hidden until the page script runs: without scripts there is no chat (edge cases). */}
      <button
        type="button"
        id="ask"
        className="tab tab-ask"
        hidden
        data-chat-script={assets.chatScript}
        data-chat-style={assets.chatStyle}
      >
        <Icon data={chat} size={24} />
        <span>{t("tabs.chat")}</span>
      </button>
    </nav>
  );
}

/** The document shell: no inline script or style, never indexed, no referrer (R15). */
export function Layout({
  t,
  locale,
  assets,
  title,
  guide,
  back,
  hero,
  tab,
  clientTexts,
  privacyHref,
  portalUrl,
  credit,
  previewTitle,
  mark,
  footer,
  referrer,
  children,
}: LayoutProps) {
  // Link previews never carry stay data: only the property name and fixed texts (FR-023).
  const preview = previewTitle ?? guide?.propertyName;
  return (
    <html
      lang={locale}
      data-public-id={guide?.publicId}
      data-offline-at=""
      data-privacy-href={privacyHref}
    >
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content={referrer ?? "no-referrer"} />
        {/* Light theme only (feature 024): one theme color, and forced dark themes stay off. */}
        <meta name="color-scheme" content="only light" />
        <meta name="theme-color" content="#F5F4F2" />
        <title>{title}</title>
        {preview ? (
          <>
            <meta property="og:type" content="website" />
            <meta property="og:title" content={preview} />
            <meta property="og:description" content={t("meta.preview")} />
            <meta property="og:locale" content={locale === "es" ? "es_CR" : "en_US"} />
            {guide?.previewImage ? (
              <meta property="og:image" content={guide.previewImage} />
            ) : portalUrl ? (
              <>
                <meta property="og:image" content={`${portalUrl}/brand/og-${locale}.png`} />
                <meta property="og:image:width" content="1200" />
                <meta property="og:image:height" content="630" />
              </>
            ) : null}
            <meta name="twitter:card" content="summary_large_image" />
          </>
        ) : null}
        <link rel="stylesheet" href={assets.style} />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" href="/icons/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <script src={assets.script} defer />
      </head>
      <body className={guide ? "guide-page" : undefined}>
        <a className="skip" href="#main">
          {t("nav.home")}
        </a>
        {guide ? <Bar guide={guide} back={back} hero={hero} t={t} /> : null}
        <div id="offline-banner" className="banner" role="status" hidden />
        <div id="notice" className="banner banner-notice" role="status" hidden />
        {/* Spec 026 SC-006: Copiar announces «Copiado» here. */}
        <p id="copy-status" className="visually-hidden" aria-live="polite" />
        <main id="main" className={hero ? "main main-hero" : "main"}>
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
                <a
                  href={`${portalUrl}/${locale}`}
                  target="_blank"
                  rel="noopener"
                  className="credit"
                >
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
        {guide ? <TabBar guide={guide} tab={tab} assets={assets} t={t} /> : null}
        {clientTexts ? (
          <script
            type="application/json"
            id="guest-texts"
            dangerouslySetInnerHTML={{ __html: jsonBlock(clientTexts) }}
          />
        ) : null}
      </body>
    </html>
  );
}
