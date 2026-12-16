import type { ReactNode } from "react";
import { GuestFrame, type GuestTab, type GuideChrome } from "@guidesk/guest-ui";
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

interface LayoutProps extends PageChrome {
  title: string;
  /** Guide pages: the public ID, links, and the client texts. */
  guide?: GuideChrome;
  /** Feature 023: the iOS back link in the header ("‹ Home"). */
  back?: { href: string; label: string };
  /** Spec 036b FR-027: a sub-page's title for the bar. */
  pageTitle?: string;
  /** Feature 023: the home's cover carries the large title, so the bar starts see-through. */
  hero?: boolean;
  /** Feature 023: the tab bar entry for this page. */
  tab?: GuestTab;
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

/** The document shell: no inline script or style, never indexed, no referrer (R15). */
export function Layout({
  t,
  locale,
  assets,
  title,
  guide,
  back,
  pageTitle,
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
        <meta name="theme-color" content="#F2F2F7" />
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
        <link rel="icon" href={assets.icons.favicon} type="image/svg+xml" />
        <link rel="apple-touch-icon" href={assets.icons.appleTouch} />
        <script src={assets.script} defer />
      </head>
      <body className={guide ? "guide-page" : undefined}>
        <GuestFrame
          t={t}
          locale={locale}
          guide={guide}
          back={back}
          pageTitle={pageTitle}
          hero={hero}
          tab={tab}
          chatAssets={{ script: assets.chatScript, style: assets.chatStyle }}
          privacyHref={privacyHref}
          portalUrl={portalUrl}
          credit={credit}
          mark={mark}
          footer={footer}
        >
          {children}
        </GuestFrame>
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
