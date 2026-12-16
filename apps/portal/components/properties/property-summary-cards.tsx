"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { PropertyBenefits, PropertyMonth, ShareOverview } from "@guidesk/contracts";
import { BenefitCodeValue } from "@/components/calendar/benefit-code-block";
import { formatStay } from "@/lib/dates";
import { formatColones } from "@/lib/provider/format";
import { useWide } from "@/lib/use-wide";
import type { CurrentWorkspace } from "@/lib/use-workspace";
import { CopyButton } from "../share/copy-button";

/**
 * The three cards of a house's Resumen (spec 032a FR-017 to FR-019; founder 2026-12-16): today's
 * stay, this month, and the guide's link. On a phone the link comes before the month. The month is
 * the slowest read, so its card holds its place while it loads, and leaves if the read fails.
 */
export function PropertySummaryCards({
  locale,
  propertyId,
  workspace,
  benefits,
  share,
  published,
}: {
  locale: string;
  propertyId: string;
  workspace: CurrentWorkspace;
  /** Null when a read failed: that card is left out. */
  benefits: PropertyBenefits | null;
  share: ShareOverview | null;
  published: boolean;
}) {
  const wide = useWide();
  const [month, setMonth] = useState<PropertyMonth | "failed" | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    workspace.api
      .get<PropertyMonth>(`/properties/${propertyId}/month`, controller.signal)
      .then(setMonth, () => {
        if (!controller.signal.aborted) setMonth("failed");
      });
    return () => controller.abort();
  }, [workspace, propertyId]);

  const monthCard =
    month === "failed" ? null : (
      <MonthCard
        key="month"
        locale={locale}
        propertyId={propertyId}
        month={month}
        withShare={workspace.canManage}
      />
    );
  const shareCard =
    share || !published ? (
      <ShareCard
        key="share"
        locale={locale}
        propertyId={propertyId}
        share={share}
        qrHref={`/api/v1/workspaces/${workspace.workspaceId}/properties/${propertyId}/share/qr.svg`}
      />
    ) : null;
  return (
    <div className="summary-cards">
      {benefits ? (
        <TodayStayCard locale={locale} propertyId={propertyId} benefits={benefits} />
      ) : null}
      {wide ? [monthCard, shareCard] : [shareCard, monthCard]}
    </div>
  );
}

/** The guide's link with copy and the QR code, once it is published (FR-017). */
function ShareCard({
  locale,
  propertyId,
  share,
  qrHref,
}: {
  locale: string;
  propertyId: string;
  share: ShareOverview | null;
  qrHref: string;
}) {
  const t = useTranslations("share");
  const s = useTranslations("properties.summary.link");
  const link = share?.published ? share.propertyLink : null;
  const shown = link?.url.replace(/^https?:\/\//, "");
  return (
    <section className="card" aria-labelledby="summary-link">
      <h2 id="summary-link">{s("title")}</h2>
      {link ? (
        <>
          <p className="summary-link">
            <code title={shown}>{shown}</code>
          </p>
          <div className="actions">
            <CopyButton
              className="button button-secondary"
              text={link.url}
              label={t("propertyLink.copy")}
              copiedLabel={t("propertyLink.copied")}
            />
            <a
              className="button button-secondary"
              href={qrHref}
              download
              aria-label={s("downloadQr")}
            >
              {s("qr")}
            </a>
          </div>
        </>
      ) : (
        <p className="muted">{t("notPublished")}</p>
      )}
      <Link className="link-row" href={`/${locale}/properties/${propertyId}/share`}>
        {s("more")}
      </Link>
    </section>
  );
}

/** The stay that covers today with its Benefits code, or a sentence and the house's stays (FR-018). */
function TodayStayCard({
  locale,
  propertyId,
  benefits,
}: {
  locale: string;
  propertyId: string;
  benefits: PropertyBenefits;
}) {
  const t = useTranslations("benefits");
  const s = useTranslations("properties.summary.today");
  const { today, zone } = benefits;
  return (
    <section className="card" aria-labelledby="summary-today">
      <h2 id="summary-today">{t("card.today")}</h2>
      {benefits.needsPin || benefits.needsCountry ? (
        <div className="alert alert-warning">
          <p>
            <strong>{t(benefits.needsPin ? "card.needsPin" : "card.needsCountry")}</strong>
          </p>
          <p>{t(benefits.needsPin ? "card.needsPinBody" : "card.needsCountryBody")}</p>
          <p>
            <Link href={`/${locale}/properties/${propertyId}/details`}>{t("editHouse")}</Link>
          </p>
        </div>
      ) : null}
      {today ? (
        <>
          <p className="summary-value">
            {formatStay(today.checkInDate, today.checkoutDate, locale)}
          </p>
          <p className="muted">
            {[today.channel, today.guests === null ? null : s("guests", { count: today.guests })]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="muted summary-code">
            {zone ? s("codeZone", { zone: zone.name }) : s("code")}
          </p>
          {today.code ? (
            <p className="benefit-code">
              <BenefitCodeValue code={today.code} />
            </p>
          ) : (
            <p>{t("card.noCode")}</p>
          )}
          <Link className="link-row" href={`/${locale}/calendar/stays/${today.stayId}`}>
            {t("card.openStay")}
          </Link>
        </>
      ) : (
        <>
          <p className="muted">{t("card.noStay")}</p>
          {zone ? <p className="muted">{t("card.zone", { name: zone.name })}</p> : null}
          <Link
            className="link-row"
            href={`/${locale}/calendar?propertyId=${encodeURIComponent(propertyId)}`}
          >
            {s("stays")}
          </Link>
        </>
      )}
    </section>
  );
}

/**
 * «Este mes» (FR-019), four figures in 2 × 2. The generated share is for owners and admins, the
 * only ones the API sends it to.
 */
function MonthCard({
  locale,
  propertyId,
  month,
  withShare,
}: {
  locale: string;
  propertyId: string;
  month: PropertyMonth | null;
  withShare: boolean;
}) {
  const t = useTranslations("properties.summary.month");
  const analytics = useTranslations("analytics");
  const figures: [string, string | undefined][] = [
    [t("opens"), month ? String(month.guideOpens) : undefined],
    [t("answered"), month ? String(month.answeredQuestions) : undefined],
    [t("purchases"), month ? String(month.purchases) : undefined],
  ];
  if (month ? month.generatedCrc !== undefined : withShare) {
    figures.push([t("generated"), month ? formatColones(locale, month.generatedCrc!) : undefined]);
  }
  return (
    <section className="card" aria-labelledby="summary-month" aria-busy={month === null}>
      <h2 id="summary-month">{t("title")}</h2>
      <dl className="summary-figures">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt className="muted">{label}</dt>
            <dd>{value ?? "–"}</dd>
          </div>
        ))}
      </dl>
      <Link className="link-row" href={`/${locale}/analytics?propertyId=${propertyId}`}>
        {analytics("open")}
      </Link>
    </section>
  );
}
