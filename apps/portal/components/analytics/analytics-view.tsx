"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { AnalyticsSummary, PropertyList } from "@guidesk/contracts";
import {
  filtersQuery,
  formatters,
  parseFilters,
  PERIODS,
  rate,
  type Filters,
  type PeriodValue,
} from "@/lib/analytics";
import { formatColones } from "@/lib/provider/format";
import { FilterBar } from "@/components/filter-bar";
import { PageHeader } from "@/components/shell/page-header";
import { StatTile, StatTiles } from "@/components/stat-tile";
import { useWorkspace } from "@/lib/use-workspace";
import { BarList } from "./bar-list";
import { DailyLineChart } from "./daily-line-chart";
import { LoadingSkeleton } from "../loading-skeleton";

/**
 * H13 Analítica (spec 032c US1): a house and a period filter kept in the address, then «Valor de
 * la guía», opens per day, «Red de comercios», the businesses where guests buy most, the topics
 * and the extras requests. «Tus ganancias» shows only when the server sends it (FR-005).
 */
export function AnalyticsView({ locale }: { locale: string }) {
  const t = useTranslations("analytics");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const router = useRouter();
  const id = useId();
  const format = useMemo(() => formatters(locale), [locale]);
  const [filters, setFilters] = useState<Filters | null>(null);
  const [houses, setHouses] = useState<{ id: string; name: string }[]>([]);
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [failed, setFailed] = useState(false);

  // The address holds the filters, so a reload or a shared link keeps them (FR-001).
  useEffect(() => setFilters(parseFilters(window.location.search)), []);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    workspace.api
      .get<PropertyList>("/properties?limit=100", controller.signal)
      .then((list) => setHouses(list.items.map(({ id: houseId, name }) => ({ id: houseId, name }))))
      .catch(() => undefined);
    return () => controller.abort();
  }, [workspace]);

  useEffect(() => {
    if (!workspace || !filters) return;
    // Only the latest choice's numbers are shown: an earlier request is cancelled.
    const controller = new AbortController();
    setFailed(false);
    setData(null);
    workspace.api
      .get<AnalyticsSummary>(`/analytics?${filtersQuery(filters)}`, controller.signal)
      .then(setData)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [workspace, filters]);

  function choose(next: Filters) {
    setFilters(next);
    router.replace(`/${locale}/analytics?${filtersQuery(next)}`, { scroll: false });
  }

  if (!workspace || !filters) return <LoadingSkeleton label={t("loading")} />;

  // A removed house isn't in the list; it stays a choice while it is the one shown.
  const options = [...houses];
  if (
    filters.propertyId &&
    data?.scope.kind === "property" &&
    !options.some((house) => house.id === filters.propertyId)
  ) {
    options.push({
      id: data.scope.propertyId,
      name: t("removedProperty", { name: data.scope.propertyName }),
    });
  }

  // Spec 035 FR-023, FR-028: one tile per number, naming the period it covers.
  const periodName = t(`periodShort.${filters.period}`);
  const tile = (label: string, value: string, hint?: ReactNode, period = true) => (
    <StatTile
      key={label}
      label={label}
      value={value}
      period={period ? periodName : undefined}
      detail={hint}
    />
  );
  const bars = (label: string, rows: { key: string; name: string; value: number }[]) => (
    <BarList
      label={label}
      rows={rows.map((row) => ({ ...row, display: format.number(row.value) }))}
      empty={t("empty.list")}
    />
  );
  const money = (amount: number) => formatColones(locale, amount);

  let body: ReactNode;
  if (failed) body = <p className="alert alert-error">{errors("internal_error")}</p>;
  else if (!data) body = <LoadingSkeleton label={t("loading")} />;
  else {
    const value = data.guideValue;
    const perStay = rate(value.stayOpens, value.stays);
    const answered = rate(value.answered, value.questions);
    const network = data.network;
    const questionsHref = `/${locale}/questions${filters.propertyId ? `?propertyId=${filters.propertyId}` : ""}`;
    body = (
      <>
        {data.period.utcFallback ? <p className="alert alert-info">{t("utcNote")}</p> : null}
        {data.scope.kind === "property" && data.scope.removed ? (
          <p className="alert alert-warning">{t("removedNote")}</p>
        ) : null}

        <h2>{t("sections.guideValue")}</h2>
        <StatTiles>
          {tile(
            t("metrics.opensPerStay"),
            perStay === null ? t("noValue") : format.decimal(perStay),
            perStay === null
              ? t("metrics.noStays")
              : t("metrics.staysOpened", { opened: value.staysOpened, stays: value.stays }),
          )}
          {tile(
            t("metrics.answered"),
            answered === null ? t("noValue") : format.percent(answered),
            answered === null
              ? t("metrics.noQuestions")
              : t("metrics.answeredHint", { answered: value.answered, questions: value.questions }),
          )}
          {/* Asked in the period, so it carries the period like its neighbours (staging V2a note 2). */}
          {tile(
            t("metrics.unanswered"),
            format.number(value.unanswered),
            <Link className="link-row" href={questionsHref}>
              {t("metrics.unansweredLink")}
            </Link>,
          )}
        </StatTiles>

        <h2>{t("sections.opens")}</h2>
        <DailyLineChart locale={locale} days={data.opensByDay} format={format} />

        <h2>{t("sections.network")}</h2>
        <p className="field-hint">{t("networkNote")}</p>
        {network.purchases === 0 && !network.earningsCrc ? (
          <p className="muted">{t("empty.network")}</p>
        ) : (
          <StatTiles>
            {tile(t("metrics.purchases"), format.number(network.purchases))}
            {tile(t("metrics.sales"), money(network.salesCrc))}
            {tile(t("metrics.saved"), money(network.savedCrc))}
            {network.earningsCrc === undefined
              ? null
              : tile(t("metrics.earnings"), money(network.earningsCrc))}
          </StatTiles>
        )}

        <h2>{t("sections.businesses")}</h2>
        <BarList
          label={t("sections.businesses")}
          rows={data.topBusinesses.map((row) => ({
            key: row.businessId,
            name: row.name,
            value: row.purchases,
            display: t("businessPurchases", { count: row.purchases }),
          }))}
          empty={t("empty.list")}
        />

        <h2>{t("sections.topics")}</h2>
        {bars(
          t("sections.topics"),
          data.topics.map((row) => ({
            key: row.topic,
            name: t(`topics.${row.topic}`),
            value: row.count,
          })),
        )}

        <h2>{t("sections.requests")}</h2>
        <StatTiles>
          {tile(t("metrics.requestsMade"), format.number(data.requests.made))}
          {(() => {
            const share = rate(data.requests.staysWithRequest, value.staysOpened);
            return tile(
              t("metrics.attach"),
              share === null ? t("noValue") : format.percent(share),
              share === null ? t("metrics.noAttach") : t("metrics.attachHint"),
            );
          })()}
        </StatTiles>
        <h3>{t("byStatus")}</h3>
        {bars(
          t("byStatus"),
          data.requests.byStatus.map((row) => ({
            key: row.status,
            name: t(`statuses.${row.status}`),
            value: row.count,
          })),
        )}
      </>
    );
  }

  return (
    <section aria-labelledby={`${id}-title`} className="analytics">
      <PageHeader title={t("title")} titleId={`${id}-title`} help={t("intro")} />
      <FilterBar label={t("filters")}>
        <div className="field">
          <label htmlFor={`${id}-property`}>{t("propertyLabel")}</label>
          <select
            id={`${id}-property`}
            value={filters.propertyId}
            onChange={(event) => choose({ ...filters, propertyId: event.target.value })}
          >
            <option value="">{t("allProperties")}</option>
            {options.map((house) => (
              <option key={house.id} value={house.id}>
                {house.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-period`}>{t("periodLabel")}</label>
          <select
            id={`${id}-period`}
            value={filters.period}
            onChange={(event) => choose({ ...filters, period: event.target.value as PeriodValue })}
          >
            {PERIODS.map((period) => (
              <option key={period} value={period}>
                {t(`periods.${period}`)}
              </option>
            ))}
          </select>
        </div>
      </FilterBar>
      <div aria-live="polite" aria-busy={!data && !failed}>
        {body}
      </div>
    </section>
  );
}
