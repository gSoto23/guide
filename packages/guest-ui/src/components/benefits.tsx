import type {
  BenefitsBusinessCard,
  BenefitsScope,
  CodeState,
  GuestGuide,
  QrData,
} from "@guidesk/contracts";
import { BENEFITS_RADIUS_VALUES, QR_PATH_PATTERN } from "@guidesk/contracts/values";
import { formatBenefitCodeForSpeech, formatDistance } from "@guidesk/domain";
import { chevron, Icon } from "@guidesk/ui";
import type { GuestLocale, Translate } from "../i18n.js";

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

/** The distance chips: 10, 25, 50 and 100 km, and «Todo el país» (FR-011, C11: plain links). */
export function DistanceChips({
  base,
  view,
  t,
}: {
  base: string;
  view: BenefitsView;
  t: Translate;
}) {
  const scopes: BenefitsScope[] = [...BENEFITS_RADIUS_VALUES, "country"];
  return (
    <nav className="chips" aria-label={t("benefits.distanceChips")} data-benefits-radius>
      {scopes.map((scope) => (
        <a
          key={scope}
          className="chip"
          href={benefitsHref(base, { scope, category: view.category })}
          aria-current={view.scope === scope ? "page" : undefined}
        >
          {scope === "country" ? t("benefits.wholeCountry") : t("benefits.radius", { km: scope })}
        </a>
      ))}
    </nav>
  );
}

/** A day as «14 de diciembre» / "December 14" (a date, not an instant). */
export function benefitsDay(locale: GuestLocale, date: string): string {
  return new Intl.DateTimeFormat(locale === "es" ? "es-CR" : "en-US", {
    day: "numeric",
    month: "long",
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

/** The code card in its four states (FR-017): active, upcoming or none, expired. */
export function BenefitsCode({
  code,
  t,
  locale,
  variant = "full",
}: {
  code: CodeState;
  t: Translate;
  locale: GuestLocale;
  /** `compact` on the home card, `large` at the till (code page and sheet). */
  variant?: "full" | "compact" | "large";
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
        {variant === "full" ? (
          <ul className="benefit-notes">
            <li>{t("benefits.oneCode")}</li>
            <li>{t("benefits.showAtTill")}</li>
          </ul>
        ) : null}
      </>
    );
  } else if (code.state === "expired") {
    body = (
      <p className="benefit-valid">
        {t("benefits.expired", { date: benefitsDay(locale, code.validUntil) })}
      </p>
    );
  } else {
    body = <p className="muted">{t("benefits.duringStay")}</p>;
  }
  return (
    <div className="benefit-code-card" data-benefits-code={variant} aria-live="polite">
      {body}
    </div>
  );
}

/** «Cómo funciona» in three numbered steps. */
export function HowItWorksSteps({ t }: { t: Translate }) {
  return (
    <section className="card" aria-labelledby="benefits-how">
      <h2 className="card-title" id="benefits-how">
        {t("benefits.howTitle")}
      </h2>
      <ol className="how-steps">
        <li>{t("benefits.how1")}</li>
        <li>{t("benefits.how2")}</li>
        <li>{t("benefits.how3")}</li>
      </ol>
    </section>
  );
}

/**
 * «Tus puntos»: the property link's notice; on the stay link the script fills the balance and
 * shows «Ver mis puntos ›».
 */
export function PointsRow({ t, pointsHref }: { t: Translate; pointsHref: string }) {
  return (
    <section className="card points-row" aria-labelledby="benefits-points">
      <h2 className="card-title" id="benefits-points">
        {t("benefits.pointsTitle")}
      </h2>
      <p className="muted" data-benefits-points>
        {t("benefits.pointsStayLink")}
      </p>
      <a className="row-link" href={pointsHref} data-benefits-stay hidden>
        {t("benefits.seePoints")}
        <Icon data={chevron} size={16} />
      </a>
    </section>
  );
}

/** Category chips as links (`?c=`), so they work without the script. */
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
  return (
    <nav className="chips" aria-label={t("benefits.chips")}>
      <a
        className="chip"
        href={benefitsHref(base, { scope: view.scope })}
        aria-current={current === null ? "page" : undefined}
      >
        {t("benefits.all")}
      </a>
      {BENEFIT_CATEGORIES.map((category) => (
        <a
          key={category}
          className="chip"
          href={benefitsHref(base, { scope: view.scope, category })}
          aria-current={current === category ? "page" : undefined}
        >
          {t(`benefits.category.${category}`)}
        </a>
      ))}
    </nav>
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
              src={business.photo.url}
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

/** G1's Guidesk Benefits card (US2 scenario 1): the code, the points and the list's link. */
export function BenefitsHomeCard({
  guide,
  t,
  locale,
}: {
  guide: GuestGuide;
  t: Translate;
  locale: GuestLocale;
}) {
  if (!guide.benefits) return null;
  return (
    <section className="card benefit-card" aria-labelledby="home-benefits">
      <h2 className="card-title" id="home-benefits">
        {t("benefits.homeCard")}
      </h2>
      <BenefitsCode
        code={guide.benefits.propertyLinkCode}
        t={t}
        locale={locale}
        variant="compact"
      />
      <p className="muted" data-benefits-points>
        {t("benefits.pointsStayLink")}
      </p>
      <a className="row-link" href={`/g/${guide.publicId}/${locale}/benefits`}>
        {t("benefits.seeBusinesses")}
        <Icon data={chevron} size={16} />
      </a>
    </section>
  );
}
