"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { AnalyticsSummary } from "@guidesk/contracts";
import { rate, type Formatters } from "@/lib/analytics";
import { formatColones } from "@/lib/provider/format";
import { StatTile, StatTiles } from "@/components/stat-tile";
import { BarList } from "./bar-list";

/**
 * The four numbers (spec 038 FR-029). «Tus ganancias» shows only when the server sends it (spec
 * 032c FR-005); without it, the purchases take its place.
 */
export function AnalyticsTiles({
  locale,
  data,
  format,
  questionsHref,
}: {
  locale: string;
  data: AnalyticsSummary;
  format: Formatters;
  questionsHref: string;
}) {
  const t = useTranslations("analytics");
  const { stays, staysOpened, stayOpens, questions, answered, unanswered } = data.guideValue;
  const { purchases, salesCrc, earningsCrc } = data.network;
  const opens = data.opensByDay.reduce((sum, entry) => sum + entry.opens, 0);
  const openedShare = rate(staysOpened, stays);
  const answeredShare = rate(answered, questions);
  const left =
    unanswered > 0 ? (
      <Link href={questionsHref}>{t("metrics.unanswered", { count: unanswered })}</Link>
    ) : null;
  return (
    <StatTiles roomy>
      <StatTile
        label={t("metrics.opens")}
        value={format.number(opens)}
        detail={t("metrics.perDay", { count: format.number(Math.round(opens / data.period.days)) })}
      />
      <StatTile
        label={t("metrics.staysOpened")}
        value={openedShare === null ? t("noValue") : format.percent(openedShare)}
        detail={
          openedShare === null
            ? t("metrics.noStays")
            : t("metrics.staysOpenedHint", {
                opened: staysOpened,
                stays,
                times: format.decimal(stayOpens / stays),
              })
        }
      />
      <StatTile
        label={t("metrics.answered")}
        value={answeredShare === null ? t("noValue") : format.percent(answeredShare)}
        detail={
          <>
            {answeredShare === null
              ? t("metrics.noQuestions")
              : t("metrics.answeredHint", { answered, questions })}
            {left ? <> · {left}</> : null}
          </>
        }
      />
      {earningsCrc === undefined ? (
        <StatTile
          label={t("metrics.purchases")}
          value={format.number(purchases)}
          detail={t("metrics.salesHint", { amount: formatColones(locale, salesCrc) })}
        />
      ) : (
        <StatTile
          label={t("metrics.earnings")}
          value={formatColones(locale, earningsCrc)}
          detail={t("metrics.purchasesHint", { count: purchases })}
        />
      )}
    </StatTiles>
  );
}

function Card({
  title,
  action,
  className,
  children,
}: {
  title: string;
  action?: ReactNode;
  className: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className={`card screen-card ${className}`} aria-labelledby={id}>
      <div className="screen-card-head">
        <h2 id={id}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** One big number over its word. */
function Figure({ value, label }: { value: string; label: string }) {
  return (
    <li>
      <strong>{value}</strong>
      <span className="muted">{label}</span>
    </li>
  );
}

/** Topics a phone shows before «Ver los 10 temas», and a wider screen. */
const FEW = 4;
const SOME = 8;

export function TopicsCard({
  topics,
  format,
}: {
  topics: AnalyticsSummary["topics"];
  format: Formatters;
}) {
  const t = useTranslations("analytics");
  const [all, setAll] = useState(false);
  const id = useId();
  return (
    <Card title={t("sections.topics")} className="analytics-topics">
      <div id={id} className={all ? undefined : "analytics-topics-some"}>
        <BarList
          label={t("sections.topics")}
          rows={topics.map(({ topic, count }) => ({
            key: topic,
            name: t(`topics.${topic}`),
            value: count,
            display: format.number(count),
          }))}
          empty={t("empty.topics")}
        />
      </div>
      {topics.length > FEW && (
        <button
          type="button"
          className={topics.length > SOME ? "button-link" : "button-link analytics-topics-phone"}
          aria-expanded={all}
          aria-controls={id}
          onClick={() => setAll((shown) => !shown)}
        >
          {all ? t("topicsLess") : t("topicsAll", { count: topics.length })}
        </button>
      )}
    </Card>
  );
}

export function NetworkCard({
  locale,
  data: { network, topBusinesses },
  format,
}: {
  locale: string;
  data: AnalyticsSummary;
  format: Formatters;
}) {
  const t = useTranslations("analytics");
  const id = useId();
  return (
    <Card title={t("sections.network")} className="analytics-network">
      {network.purchases === 0 ? (
        <p className="muted">{t("empty.network")}</p>
      ) : (
        <>
          <ul className="analytics-figures analytics-figures-spread">
            <Figure value={formatColones(locale, network.salesCrc)} label={t("network.sales")} />
            <Figure value={formatColones(locale, network.savedCrc)} label={t("network.saved")} />
            <Figure
              value={format.number(network.purchases)}
              label={t("network.purchases", { count: network.purchases })}
            />
          </ul>
          <h3 id={id}>{t("sections.businesses")}</h3>
          <ul className="analytics-shops" aria-labelledby={id}>
            {topBusinesses.map((shop) => (
              <li key={shop.businessId}>
                <strong>{shop.name}</strong>
                <span className="muted">{t("businessPurchases", { count: shop.purchases })}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

export function ExtrasCard({
  locale,
  data: { requests, guideValue },
  format,
}: {
  locale: string;
  data: AnalyticsSummary;
  format: Formatters;
}) {
  const t = useTranslations("analytics");
  const share = rate(requests.staysWithRequest, guideValue.staysOpened);
  return (
    <Card
      title={t("sections.requests")}
      className="analytics-extras"
      action={<Link href={`/${locale}/extras`}>{t("requestsLink")}</Link>}
    >
      {requests.made === 0 && requests.byStatus.length === 0 ? (
        <p className="muted">{t("empty.requests")}</p>
      ) : (
        <>
          <ul className="analytics-figures">
            <Figure
              value={format.number(requests.made)}
              label={t("requests.made", { count: requests.made })}
            />
            {share === null ? null : (
              <Figure value={format.percent(share)} label={t("requests.share")} />
            )}
          </ul>
          <ul className="analytics-states" aria-label={t("byStatus")}>
            {requests.byStatus.map(({ status, count }) => (
              <li
                key={status}
                className={`badge badge-${status === "confirmed" ? "success" : "neutral"}`}
              >
                {t(`statuses.${status}`, { count })}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
