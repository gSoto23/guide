import type { BenefitsBusinessCard, BenefitsScope, CodeState, QrData } from "@guidesk/contracts";
import { BENEFITS_RADIUS_VALUES, QR_PATH_PATTERN } from "@guidesk/contracts/values";
import { formatBenefitCodeForSpeech, formatDistance } from "@guidesk/domain";
import { yearShown } from "@guidesk/domain/time-text";
import { chevron, Icon } from "@guidesk/ui";
import type { GuestLocale, Translate } from "../i18n.js";
import { imageSources, SIZES } from "./image.js";
import { Sheet } from "./sheet.js";

/**
 * Guidesk Benefits on the guide (spec 028 US2 to US4, research R8): the code card, the QR drawn
 * from path data, «Cómo funciona», the points row, the distance and category chips and the
 * business cards. The
 * page is the property link's view; on the stay link the page script replaces the code and the
 * points (`data-benefits-*` hooks). Nothing here is per-stay data the CDN could not share.
 */

export const BENEFIT_CATEGORIES = ["food", "tours", "souvenirs"] as const;
type BenefitCategory = (typeof BENEFIT_CATEGORIES)[number];

/** What G4 shows (FR-011a): a distance or the whole country, a category or all, and a page. */
export interface BenefitsView {
  scope: BenefitsScope;
  category: BenefitCategory | null;
  page: number;
}

/**
 * G4's address for a view (FR-011a: the choice lives in the page address, so it works without
 * script): `?r=` the distance in km or `country`, `?c=` the category, `?p=` the page after the
 * first. The chips always name the distance, so an address without one (the tab bar, the home
 * card) is where the page script restores the guest's last choice.
 */
export function benefitsHref(base: string, view: Partial<BenefitsView>): string {
  const params = new URLSearchParams();
  if (view.scope !== undefined) params.set("r", String(view.scope));
  if (view.category) params.set("c", view.category);
  if (view.category && view.page && view.page > 1) params.set("p", String(view.page));
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

const SCOPES: BenefitsScope[] = [...BENEFITS_RADIUS_VALUES, "country"];

/** A stop's name: «50 km» or «Todo el país». */
export function scopeName(scope: BenefitsScope, t: Translate): string {
  return scope === "country" ? t("benefits.wholeCountry") : t("benefits.radius", { km: scope });
}

/** Spec 036b FR-002: «Hasta 50 km · 3 comercios», «Todo el país · 12 comercios». */
export function scopeLine(scope: BenefitsScope, count: number, t: Translate): string {
  const reach =
    scope === "country" ? t("benefits.wholeCountry") : t("benefits.upTo", { km: scope });
  const businesses =
    count === 1 ? t("benefits.businessesOne") : t("benefits.businessesOther", { count });
  return `${reach} · ${businesses}`;
}

/**
 * Spec 036b decision 3 (FR-001 to FR-004): one slider of five evenly spaced stops, 10, 25, 50 and
 * 100 km and «Todo el país». Without the script the stops are plain links (FR-011a); the script
 * shows the native range input, which gives the keyboard, Home and End and the spoken value, and
 * applies a value on release without leaving the page.
 */
export function DistanceSlider({
  base,
  view,
  count,
  t,
}: {
  base: string;
  view: BenefitsView;
  count: number;
  t: Translate;
}) {
  const index = SCOPES.indexOf(view.scope);
  return (
    <div className="distance" data-benefits-distance>
      <div className="distance-head">
        <span className="distance-label" id="distance-label">
          {t("benefits.distanceName")}
        </span>
        <span className="distance-value" aria-live="polite" data-benefits-value>
          {scopeLine(view.scope, count, t)}
        </span>
      </div>
      <input
        type="range"
        className="distance-range"
        min={0}
        max={SCOPES.length - 1}
        step={1}
        defaultValue={index}
        aria-labelledby="distance-label"
        aria-valuetext={scopeName(view.scope, t)}
        data-names={SCOPES.map((scope) => scopeName(scope, t)).join("|")}
        hidden
      />
      <ul className="distance-stops">
        {SCOPES.map((scope) => (
          <li key={scope}>
            <a
              href={benefitsHref(base, { scope, category: view.category })}
              aria-current={view.scope === scope ? "page" : undefined}
              data-benefits-scope={scope}
            >
              {scopeName(scope, t)}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A day as «14 de diciembre» / "December 14" (a date, not an instant), with the year when it isn't
 * this one (spec 045 FR-B01): the server's, in UTC; the page script then uses the house's.
 */
export function benefitsDay(
  locale: GuestLocale,
  date: string,
  year = String(new Date().getUTCFullYear()),
): string {
  return new Intl.DateTimeFormat(locale === "es" ? "es-CR" : "en-US", {
    day: "numeric",
    month: "long",
    ...yearShown(date, year),
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

/** The QR as an SVG path; nothing is drawn unless the path is plain path data (R8). */
export function QrImage({ qr, label }: { qr: QrData; label: string }) {
  if (!QR_PATH_PATTERN.test(qr.path) || !Number.isInteger(qr.size) || qr.size <= 0) return null;
  return (
    <svg
      className="qr"
      viewBox={`0 0 ${qr.size} ${qr.size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect width={qr.size} height={qr.size} fill="#fff" />
      <path d={qr.path} fill="#000" />
    </svg>
  );
}

/** The code as text, read character by character by screen readers (FR-020). */
function CodeText({ code, t, large }: { code: string; t: Translate; large?: boolean }) {
  return (
    <p className={large ? "benefit-code benefit-code-large" : "benefit-code"}>
      <span aria-hidden="true" translate="no">
        {code}
      </span>
      <span className="visually-hidden">
        {t("benefits.codeSpelled", { characters: formatBenefitCodeForSpeech(code) })}
      </span>
    </p>
  );
}

/** The code card in its states (FR-017): active (from the booking), none, expired. */
export function BenefitsCode({
  code,
  t,
  locale,
  variant,
}: {
  code: CodeState;
  t: Translate;
  locale: GuestLocale;
  /** `compact` on the home card and G4 (no QR), `large` at the till (code page and sheet). */
  variant: "compact" | "large";
}) {
  let body;
  if (code.state === "active") {
    body = (
      <>
        {variant === "compact" ? null : <QrImage qr={code.qr} label={t("benefits.qrLabel")} />}
        <CodeText code={code.code} t={t} large={variant === "large"} />
        <p className="benefit-valid">
          {t("benefits.validUntil", { date: benefitsDay(locale, code.validUntil) })}
        </p>
      </>
    );
  } else if (code.state === "expired") {
    body = (
      <p className="benefit-valid">
        {t("benefits.expired", { date: benefitsDay(locale, code.validUntil) })}
      </p>
    );
  } else {
    body = <p className="muted">{t("benefits.codeLater")}</p>;
  }
  return (
    <div className="benefit-code-card" data-benefits-code={variant} aria-live="polite">
      {body}
    </div>
  );
}

/** «Cómo funciona» in three numbered steps, folded below G4's list (V1-09, variant B). */
export function HowItWorksSteps({ t }: { t: Translate }) {
  return (
    <details className="card how-card">
      <summary>{t("benefits.howTitle")}</summary>
      <ol className="how-steps">
        <li>{t("benefits.how1")}</li>
        <li>{t("benefits.how2")}</li>
        <li>{t("benefits.how3")}</li>
      </ol>
    </details>
  );
}

/** Category chips as links (`?c=`), so they work without the script; the script filters in place. */
export function CategoryChips({
  base,
  view,
  t,
}: {
  base: string;
  view: BenefitsView;
  t: Translate;
}) {
  const current = view.category;
  // Spec 036b FR-007: a visible label, and the same in-page filtering as the slider.
  return (
    <div className="category-filter">
      <span className="distance-label" id="category-label">
        {t("benefits.categoryLabel")}
      </span>
      <nav className="chips" aria-labelledby="category-label" data-benefits-chips>
        <a
          className="chip"
          href={benefitsHref(base, { scope: view.scope })}
          aria-current={current === null ? "page" : undefined}
          data-benefits-category=""
        >
          {t("benefits.all")}
        </a>
        {BENEFIT_CATEGORIES.map((category) => (
          <a
            key={category}
            className="chip"
            href={benefitsHref(base, { scope: view.scope, category })}
            aria-current={current === category ? "page" : undefined}
            data-benefits-category={category}
          >
            {t(`benefits.category.${category}`)}
          </a>
        ))}
      </nav>
    </div>
  );
}

/** «Comida · a 800 m»: the category and, when both pins exist, the distance. */
export function businessMeta(
  business: Pick<BenefitsBusinessCard, "category" | "distanceMeters">,
  t: Translate,
  locale: GuestLocale,
): string[] {
  const parts = [t(`benefits.category.${business.category}`)];
  if (business.distanceMeters !== null) {
    parts.push(
      t("benefits.distance", {
        distance: formatDistance(business.distanceMeters, locale === "es" ? "es-CR" : "en-US"),
      }),
    );
  }
  return parts;
}

/** One business in G4: its photo in a fixed box, name, category · distance, and offer. */
export function BusinessCard({
  business,
  href,
  t,
  locale,
}: {
  business: BenefitsBusinessCard;
  href: string;
  t: Translate;
  locale: GuestLocale;
}) {
  return (
    <li>
      <a className="business-card" href={href}>
        <span className="business-photo">
          {business.photo ? (
            <img
              {...imageSources(business.photo, SIZES.thumb)}
              alt=""
              width={160}
              height={120}
              loading="lazy"
              decoding="async"
            />
          ) : null}
        </span>
        <span className="business-body">
          <span className="business-name">{business.name}</span>
          <span className="muted">{businessMeta(business, t, locale).join(" · ")}</span>
          <span className="business-offer">{business.offer.text}</span>
        </span>
        <Icon data={chevron} size={16} className="row-chevron" />
      </a>
    </li>
  );
}

/** The two lines under a large code: one code for every business, shown at the till. */
export function TillNotes({ t }: { t: Translate }) {
  return (
    <ul className="benefit-notes">
      <li>{t("benefits.oneCode")}</li>
      <li>{t("benefits.showAtTill")}</li>
    </ul>
  );
}

/**
 * The code card (V1-09 variant B), the same on «Beneficios» and on the home (spec 036b GH-6,
 * FR-037): the code, its date, «Mostrar el QR en caja» with its sheet, and the points line. The
 * home adds «Ver comercios ›». On the stay link the page script fills the code and the points.
 */
export function BenefitsCodeCard({
  code,
  base,
  t,
  locale,
  seeBusinesses = false,
}: {
  code: CodeState;
  base: string;
  t: Translate;
  locale: GuestLocale;
  seeBusinesses?: boolean;
}) {
  return (
    <>
      <section className="card benefit-card code-card" aria-labelledby="benefits-code">
        <h2 className="code-label" id="benefits-code">
          {t("benefits.codeLabel")}
        </h2>
        <BenefitsCode code={code} t={t} locale={locale} variant="compact" />
        <a
          className="button-tinted code-qr"
          href={`${base}/code`}
          data-sheet="code-sheet"
          data-benefits-active
          hidden={code.state !== "active"}
        >
          {t("benefits.showQr")}
        </a>
        {/* The property link's notice; on the stay link the script fills the balance. */}
        <p className="code-points">
          <span data-benefits-points>{t("benefits.pointsStayLink")}</span>
          <span data-benefits-stay hidden>
            {" · "}
            <a href={`${base}/points`}>{t("benefits.seePoints")}</a>
          </span>
        </p>
        {seeBusinesses ? (
          <a className="row-link" href={base}>
            {t("benefits.seeBusinesses")}
            <Icon data={chevron} size={16} />
          </a>
        ) : null}
      </section>
      <Sheet id="code-sheet" title={t("benefits.codePageTitle")} t={t}>
        <BenefitsCode code={code} t={t} locale={locale} variant="large" />
        <TillNotes t={t} />
      </Sheet>
    </>
  );
}
