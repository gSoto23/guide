import Link from "next/link";
import { useTranslations } from "next-intl";
import type { GuideView, PropertyBenefits, PropertyMonth, ShareOverview } from "@guidesk/contracts";
import { BenefitCodeValue } from "@/components/calendar/benefit-code-block";
import { ASSISTANT_TEST_ANCHOR } from "@/lib/assistant";
import { formatColones, formatShortDay } from "@/lib/provider/format";
import { CopyButton } from "../share/copy-button";

/**
 * The cards of a house's Resumen (spec 032a US3, FR-016 to FR-019). They only show what they are
 * given; {@link PropertySummaryAside} reads it.
 */

/** The guide's state, blocks, completion and up to three missing topics (FR-016). */
export function GuideStatusCard({
  locale,
  propertyId,
  guide,
}: {
  locale: string;
  propertyId: string;
  guide: GuideView | null;
}) {
  const t = useTranslations("properties.summary");
  const g = useTranslations("guide");
  const assistant = useTranslations("assistant");
  // Topic ids hold a dot («arrival.directions»), which a message path can't, so read them raw.
  const topicNames = g.raw("topics") as Record<string, { name: string } | undefined>;
  const state = guide
    ? guide.status === "published" && guide.hasUnpublishedChanges
      ? "published_changes"
      : guide.status
    : null;
  return (
    <section className="card" aria-labelledby="summary-guide">
      <h2 id="summary-guide">{t("guide.title")}</h2>
      {guide && state ? (
        <>
          <p>
            <span className={`badge ${guide.status === "published" ? "badge-ready" : ""}`}>
              {g(`guideStatus.${state}`)}
            </span>
          </p>
          <p className="muted">
            {t("guide.facts", { blocks: guide.sections.length, score: guide.completeness })}
          </p>
          {guide.missingTopics.length > 0 ? (
            <p>
              {t("guide.missing", {
                topics: guide.missingTopics
                  .slice(0, 3)
                  .map((topic) => topicNames[topic.topicId]?.name ?? topic.topicId)
                  .join(", "),
              })}
            </p>
          ) : null}
        </>
      ) : (
        <p className="muted">{t("guide.none")}</p>
      )}
      <p className="actions">
        <Link href={`/${locale}/properties/${propertyId}/guide`}>{g("review.open")}</Link>
        {/* Spec 025 FR-009: try the chat on this house, as the old assistant card did. */}
        <Link
          href={`/${locale}/settings/assistant?property=${encodeURIComponent(propertyId)}#${ASSISTANT_TEST_ANCHOR}`}
        >
          {assistant("summary.test")}
        </Link>
      </p>
    </section>
  );
}

/** The property link with copy and the QR code, once the guide is published (FR-017). */
export function PropertyLinkCard({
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
  const s = useTranslations("properties.summary");
  const link = share?.published ? share.propertyLink : null;
  return (
    <section className="card" aria-labelledby="summary-link">
      <h2 id="summary-link">{t("propertyLink.title")}</h2>
      {link ? (
        <>
          <p className="share-link">
            <code>{link.url}</code>
          </p>
          <div className="actions">
            <CopyButton
              className="button button-secondary"
              text={link.url}
              label={t("propertyLink.copy")}
              copiedLabel={t("propertyLink.copied")}
            />
            <a className="button button-secondary" href={qrHref} download>
              {s("link.qr")}
            </a>
          </div>
        </>
      ) : (
        <p className="muted">{t("notPublished")}</p>
      )}
      <Link href={`/${locale}/properties/${propertyId}/share`}>{s("link.more")}</Link>
    </section>
  );
}

/** The stay that covers today with its Benefits code, or a sentence and the house's stays (FR-018). */
export function TodayStayCard({
  locale,
  propertyId,
  benefits,
}: {
  locale: string;
  propertyId: string;
  benefits: PropertyBenefits | null;
}) {
  const t = useTranslations("benefits");
  const s = useTranslations("properties.summary");
  const today = benefits?.today ?? null;
  return (
    <section className="card property-benefits" aria-labelledby="summary-today">
      <h2 id="summary-today">{t("card.today")}</h2>
      {benefits && (benefits.needsPin || benefits.needsCountry) ? (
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
          <p>
            {t("card.dates", {
              checkIn: formatShortDay(locale, today.checkInDate),
              checkout: formatShortDay(locale, today.checkoutDate),
            })}
          </p>
          <p className="muted">
            {[
              today.channel,
              today.guests === null ? null : s("today.guests", { count: today.guests }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {today.code ? (
            <p className="benefit-code">
              <BenefitCodeValue code={today.code} />
            </p>
          ) : (
            <p className="muted">{t("card.noCode")}</p>
          )}
          <Link href={`/${locale}/calendar/stays/${today.stayId}`}>{t("card.openStay")}</Link>
        </>
      ) : (
        <>
          <p className="muted">{t("card.noStay")}</p>
          <Link href={`/${locale}/calendar?propertyId=${encodeURIComponent(propertyId)}`}>
            {s("today.stays")}
          </Link>
        </>
      )}
      {benefits?.zone ? (
        <p className="muted">{t("card.zone", { name: benefits.zone.name })}</p>
      ) : null}
    </section>
  );
}

/** «Este mes en {casa}» (FR-019): the share generated shows only when the API sends it. */
export function PropertyMonthCard({
  locale,
  propertyId,
  name,
  month,
}: {
  locale: string;
  propertyId: string;
  name: string;
  month: PropertyMonth;
}) {
  const t = useTranslations("properties.summary.month");
  const analytics = useTranslations("analytics");
  const rows: [string, string][] = [
    [t("opens"), String(month.guideOpens)],
    [t("answered"), String(month.answeredQuestions)],
    [t("purchases"), String(month.purchases)],
    ...(month.generatedCrc === undefined
      ? []
      : [[t("generated"), formatColones(locale, month.generatedCrc)] as [string, string]]),
  ];
  return (
    <section className="card" aria-labelledby="summary-month">
      <h2 id="summary-month">{t("title", { house: name })}</h2>
      <dl className="facts-list">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <Link href={`/${locale}/properties/${propertyId}/analytics`}>{analytics("open")}</Link>
    </section>
  );
}
