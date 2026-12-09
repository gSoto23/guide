import type {
  CodeState,
  GuestBenefits,
  GuestBenefitsBusiness,
  GuestGuide,
} from "@guidesk/contracts";
import type { ReactNode } from "react";
import { chevron, Icon, pin } from "@guidesk/ui";
import {
  BENEFIT_CATEGORIES,
  BenefitsCode,
  benefitsDay,
  BusinessCard,
  businessMeta,
  CategoryChips,
  HowItWorksSteps,
  PointsRow,
  type BenefitCategory,
} from "../components/benefits.js";
import { mapEmbedUrl } from "../components/home.js";
import { guideChrome, Layout } from "../components/layout.js";
import type { GuestLocale, Translate } from "../i18n.js";
import { clientTexts, type GuidePageInput } from "./guide-pages.js";

/**
 * Guidesk Benefits pages (spec 028): G4 the zone's businesses, G5 one business, the code page (the
 * sheet's fallback without script), G6 Mis puntos and Canjear puntos. All are the property link's
 * view and shared-cacheable; the stay link's script fills its own code and points.
 */

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export const benefitsBase = (guide: GuestGuide, locale: GuestLocale) =>
  `/g/${guide.publicId}/${locale}/benefits`;

/** Only real categories filter the list; anything else shows every business. */
export function categoryOf(value: string | null): BenefitCategory | null {
  return BENEFIT_CATEGORIES.find((category) => category === value) ?? null;
}

function chrome(input: GuidePageInput, path: string, title: string, back?: string) {
  const { guide, t } = input;
  return {
    ...input,
    title: `${title} · ${guide.propertyName}`,
    guide: guideChrome(input, `/benefits${path}`),
    tab: "benefits" as const,
    clientTexts: clientTexts(t, true),
    credit: guide.credit,
    ...(back
      ? { back: { href: back, label: path.split("/").length > 2 ? title : t("benefits.back") } }
      : {}),
  };
}

/** The line shown where «Mostrar mi código» would be when there is no active code. */
function inactiveLine(code: CodeState, t: Translate, locale: GuestLocale): string {
  return code.state === "expired"
    ? t("benefits.expired", { date: benefitsDay(locale, code.validUntil) })
    : t("benefits.duringStay");
}

/** G4 (FR-011 to FR-013): the code, «Cómo funciona», the points and the zone's businesses. */
export function BenefitsPage(
  input: GuidePageInput & { benefits: GuestBenefits; category: BenefitCategory | null },
) {
  const { guide, t, locale, benefits, category } = input;
  const base = benefitsBase(guide, locale);
  const shown = benefits.businesses.filter(
    (business) => category === null || business.category === category,
  );
  return (
    <Layout {...chrome(input, "", t("benefits.title"))}>
      <hgroup className="page-head">
        <h1 className="title" id="page-title">
          {t("benefits.title")}
        </h1>
        <p className="zone">{t("benefits.zone", { zone: benefits.zoneName })}</p>
      </hgroup>
      <section className="card benefit-card" aria-label={t("benefits.codeLabel")}>
        <BenefitsCode code={benefits.propertyLinkCode} t={t} locale={locale} />
      </section>
      <HowItWorksSteps t={t} />
      <PointsRow t={t} pointsHref={`${base}/points`} />
      <section aria-labelledby="benefits-list">
        <h2 className="group-title" id="benefits-list">
          {t("benefits.seeBusinesses")}
        </h2>
        <CategoryChips base={base} current={category} t={t} />
        {shown.length > 0 ? (
          <ul className="business-list">
            {shown.map((business) => (
              <BusinessCard
                key={business.id}
                business={business}
                href={`${base}/${business.id}`}
                t={t}
                locale={locale}
              />
            ))}
          </ul>
        ) : (
          <p className="muted">{t("benefits.noneInCategory")}</p>
        )}
      </section>
    </Layout>
  );
}

/** A bottom sheet the page script opens (`a[data-sheet]`, `[data-report]`); closed without it. */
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
      <div className="sheet-grabber" />
      <div className="sheet-head">
        <span />
        <h2 className="sheet-title" id={`${id}-title`}>
          {title}
        </h2>
        <button type="button" className="sheet-close" aria-label={t("benefits.close")} data-close>
          ✕
        </button>
      </div>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}

/** «Mostrar mi código»: a sheet with the script, the code page without it (FR-016). */
function ShowCode({
  business,
  label,
  input,
}: {
  business: GuestBenefitsBusiness;
  label: string;
  input: GuidePageInput;
}) {
  const { guide, t, locale } = input;
  const code = business.propertyLinkCode;
  const active = code.state === "active";
  return (
    <>
      <a
        className="button-primary button-block"
        href={`${benefitsBase(guide, locale)}/${business.id}/code`}
        data-sheet="code-sheet"
        data-benefits-active
        hidden={!active}
      >
        {label}
      </a>
      <p className="muted" data-benefits-inactive hidden={active}>
        {inactiveLine(code, t, locale)}
      </p>
      <Sheet id="code-sheet" title={t("benefits.codePageTitle")} t={t}>
        <BenefitsCode code={code} t={t} locale={locale} variant="large" />
      </Sheet>
    </>
  );
}

function Hours({ business, t }: { business: GuestBenefitsBusiness; t: Translate }) {
  const hours = business.hours;
  if (!hours || WEEKDAYS.every((day) => hours[day].length === 0)) return null;
  return (
    <section className="card" aria-labelledby="business-hours">
      <h2 className="card-title" id="business-hours">
        {t("benefits.hours")}
      </h2>
      <dl className="hours">
        {WEEKDAYS.map((day) => (
          <div key={day}>
            <dt>{t(`benefits.days.${day}`)}</dt>
            <dd>
              {hours[day].length === 0
                ? t("benefits.closed")
                : hours[day].map((range) => `${range.open}–${range.close}`).join(", ")}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** True when G5 draws the map frame: the business's pin and the stage's key (FR-014). */
export function businessDrawsMap(business: GuestBenefitsBusiness, mapsKey: string | null): boolean {
  return Boolean(business.pin && mapsKey);
}

/** G5 (FR-014 to FR-016): photos, offer, «Mostrar mi código», hours, address, map and links. */
export function BusinessPage(input: GuidePageInput & { business: GuestBenefitsBusiness }) {
  const { guide, t, locale, business } = input;
  const base = benefitsBase(guide, locale);
  const meta = businessMeta(business, t, locale);
  if (business.openNow !== null) {
    meta.push(business.openNow ? t("benefits.openNow") : t("benefits.closedNow"));
  }
  const code = business.propertyLinkCode;
  const shop = business.category === "souvenirs";
  const pills = [
    business.links.directions
      ? { href: business.links.directions, label: t("benefits.directions") }
      : null,
    business.links.instagram ? { href: business.links.instagram, label: "Instagram" } : null,
    business.links.tiktok ? { href: business.links.tiktok, label: "TikTok" } : null,
  ].filter((pill): pill is { href: string; label: string } => pill !== null);
  return (
    <Layout {...chrome(input, `/${business.id}`, business.name, base)}>
      {business.photos.length > 0 ? (
        <div className="business-photos">
          {business.photos.map((photo, index) => (
            <img
              key={photo.url}
              src={photo.url}
              alt={index === 0 ? photo.alt : ""}
              width={640}
              height={480}
              loading={index === 0 ? "eager" : "lazy"}
              decoding="async"
            />
          ))}
        </div>
      ) : null}
      <hgroup className="page-head">
        <h1 className="title" id="page-title">
          {business.name}
        </h1>
        <p className="muted">{meta.join(" · ")}</p>
      </hgroup>
      {shop ? (
        <section className="card offer-callout" aria-labelledby="shop-points">
          <h2 className="card-title" id="shop-points">
            {t("benefits.redeemHere")}
          </h2>
          <p data-benefits-balance>{t("benefits.pointsStayLink")}</p>
          <ShowCode business={business} label={t("benefits.showCodeRedeem")} input={input} />
          <p
            className="muted"
            data-benefits-active
            data-benefits-redeem
            hidden={code.state !== "active"}
          >
            {code.state === "active"
              ? t("benefits.redeemBefore", { date: benefitsDay(locale, code.validUntil) })
              : null}
          </p>
        </section>
      ) : null}
      <section className="card offer-callout" aria-labelledby="business-offer">
        <h2 className="card-title" id="business-offer">
          {t("benefits.yourDiscount")}
        </h2>
        <p className="business-offer">{business.offer.text}</p>
        <p className="muted">{business.offer.condition}</p>
        {shop ? null : (
          <ShowCode business={business} label={t("benefits.showCode")} input={input} />
        )}
      </section>
      {business.souvenirs && business.souvenirs.length > 0 ? (
        <section aria-labelledby="business-souvenirs">
          <h2 className="group-title" id="business-souvenirs">
            {t("benefits.souvenirs")}
          </h2>
          <SouvenirGrid souvenirs={business.souvenirs} t={t} />
        </section>
      ) : null}
      <Hours business={business} t={t} />
      {business.address || business.pin ? (
        <section className="card" aria-labelledby="business-address">
          <h2 className="card-title" id="business-address">
            {t("benefits.address")}
          </h2>
          {business.address ? <p>{business.address}</p> : null}
          {business.pin && input.mapsKey ? (
            <div className="map-box">
              <p className="map-placeholder" aria-hidden="true">
                <Icon data={pin} size={28} />
                <span>{business.address ?? business.name}</span>
              </p>
              <iframe
                src={mapEmbedUrl(
                  `${business.pin.latitude},${business.pin.longitude}`,
                  input.mapsKey,
                  guide.language,
                )}
                title={t("benefits.mapTitle", { business: business.name })}
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          ) : null}
        </section>
      ) : null}
      {pills.length > 0 ? (
        <p className="pills">
          {pills.map((item) => (
            <a key={item.label} className="pill" href={item.href} target="_blank" rel="noopener">
              {item.label}
            </a>
          ))}
        </p>
      ) : null}
    </Layout>
  );
}

function SouvenirGrid({
  souvenirs,
  t,
}: {
  souvenirs: NonNullable<GuestBenefitsBusiness["souvenirs"]>;
  t: Translate;
}) {
  return (
    <ul className="souvenir-grid">
      {souvenirs.map((souvenir) => (
        <li key={souvenir.id} className="souvenir">
          <span className="souvenir-photo">
            {souvenir.photo ? (
              <img
                src={souvenir.photo.url}
                alt=""
                width={160}
                height={160}
                loading="lazy"
                decoding="async"
              />
            ) : null}
          </span>
          <span className="souvenir-name">{souvenir.name}</span>
          <span className="muted">{pointsLabel(souvenir.points, t)}</span>
          <span className="souvenir-missing" data-benefits-missing={souvenir.points} hidden />
        </li>
      ))}
    </ul>
  );
}

function pointsLabel(count: number, t: Translate): string {
  return count === 1 ? t("benefits.pointsOne") : t("benefits.pointsOther", { count });
}

/** The code at cashier size (FR-016): the sheet's content as a page, for guests without script. */
export function CodePage(input: GuidePageInput & { business: GuestBenefitsBusiness }) {
  const { guide, t, locale, business } = input;
  const back = `${benefitsBase(guide, locale)}/${business.id}`;
  return (
    <Layout
      {...chrome(input, `/${business.id}/code`, t("benefits.codePageTitle"), back)}
      back={{ href: back, label: business.name }}
    >
      <h1 className="title" id="page-title">
        {t("benefits.codePageTitle")}
      </h1>
      <section className="card benefit-card">
        <BenefitsCode code={business.propertyLinkCode} t={t} locale={locale} variant="large" />
      </section>
    </Layout>
  );
}

/** G6 Mis puntos (FR-021 to FR-024): the stay link's script fills the balance and the list. */
export function PointsPage(input: GuidePageInput) {
  const { guide, t, locale } = input;
  const base = benefitsBase(guide, locale);
  return (
    <Layout {...chrome(input, "/points", t("benefits.myPoints"), base)}>
      <h1 className="title" id="page-title">
        {t("benefits.myPoints")}
      </h1>
      <section className="card">
        <p className="points-balance" data-benefits-balance>
          {t("benefits.pointsStayLink")}
        </p>
        <p className="muted">{t("benefits.rule")}</p>
      </section>
      <section aria-labelledby="points-entries" data-benefits-stay hidden>
        <h2 className="group-title" id="points-entries">
          {t("benefits.pointsTitle")}
        </h2>
        <ul className="group points-entries" data-benefits-entries />
        <p className="muted" data-benefits-empty hidden>
          {t("benefits.noPurchases")}
        </p>
        <p>
          <button type="button" className="button-secondary" data-benefits-report hidden>
            {t("benefits.missingLink")}
          </button>
        </p>
        <p className="muted" data-report-expired hidden>
          {t("benefits.missingExpired")}
        </p>
      </section>
      <ul className="group">
        <li>
          <a className="row" href={`${base}/redeem`}>
            <span className="row-body">
              <span className="row-title">{t("benefits.redeemTitle")}</span>
              <Icon data={chevron} size={16} className="row-chevron" />
            </span>
          </a>
        </li>
      </ul>
      <p className="muted">{t("benefits.notMoney")}</p>
      <ReportSheet t={t} />
    </Layout>
  );
}

/** «¿Falta una compra?» (FR-023): the script opens it, fills the businesses and sends it. */
function ReportSheet({ t }: { t: Translate }) {
  return (
    <Sheet id="report-sheet" title={t("benefits.missingTitle")} t={t}>
      <form className="extra-form" id="report-form" noValidate>
        <div className="field">
          <label className="label" htmlFor="report-business">
            {t("benefits.missingBusiness")}
          </label>
          <select className="field-input" id="report-business" name="businessId" required>
            <option value="">{t("benefits.missingChoose")}</option>
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="report-date">
            {t("benefits.missingDate")}
          </label>
          <input
            className="field-input"
            id="report-date"
            type="date"
            name="purchaseDate"
            required
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="report-amount">
            {t("benefits.missingAmount")}
          </label>
          <input
            className="field-input"
            id="report-amount"
            type="number"
            inputMode="numeric"
            name="approxAmountCrc"
            min={1}
            max={5000000}
            step={1}
            required
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="report-note">
            {t("benefits.missingNote")}
          </label>
          <textarea className="field-input" id="report-note" name="note" maxLength={500} rows={3} />
        </div>
        <p className="error" data-report-error role="alert" hidden />
        <button type="submit" className="button-primary button-block">
          {t("benefits.missingSend")}
        </button>
      </form>
      <p data-report-status role="status" />
    </Sheet>
  );
}

/** Canjear puntos (US4): where to redeem and the catalog, with the shortfall on the stay link. */
export function RedeemPage(input: GuidePageInput & { shops: GuestBenefitsBusiness[] }) {
  const { guide, t, locale, shops } = input;
  const base = benefitsBase(guide, locale);
  return (
    <Layout {...chrome(input, "/redeem", t("benefits.redeemTitle"), `${base}/points`)}>
      <h1 className="title" id="page-title">
        {t("benefits.redeemTitle")}
      </h1>
      <p data-benefits-balance>{t("benefits.pointsStayLink")}</p>
      {shops.length === 0 ? (
        <p className="muted">{t("benefits.noShops")}</p>
      ) : (
        <>
          <section aria-labelledby="redeem-where">
            <h2 className="group-title" id="redeem-where">
              {t("benefits.whereToRedeem")}
            </h2>
            <ul className="group">
              {shops.map((shop) => (
                <li key={shop.id} className="row">
                  <span className="row-body">
                    <a className="row-title" href={`${base}/${shop.id}`}>
                      {shop.name}
                    </a>
                    {shop.links.directions ? (
                      <a href={shop.links.directions} target="_blank" rel="noopener">
                        {t("benefits.directions")}
                      </a>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="redeem-catalog">
            <h2 className="group-title" id="redeem-catalog">
              {t("benefits.catalog")}
            </h2>
            <SouvenirGrid souvenirs={shops.flatMap((shop) => shop.souvenirs ?? [])} t={t} />
          </section>
        </>
      )}
    </Layout>
  );
}
