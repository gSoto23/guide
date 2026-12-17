"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { AnalyticsSummary, PropertyList } from "@guidesk/contracts";
import { filtersQuery, formatters, parseFilters, PERIODS, type Filters } from "@/lib/analytics";
import { Segmented } from "@/components/segmented";
import { PageHeader } from "@/components/shell/page-header";
import { useWorkspace } from "@/lib/use-workspace";
import { AnalyticsTiles, ExtrasCard, NetworkCard, TopicsCard } from "./analytics-cards";
import { DailyLineChart } from "./daily-line-chart";
import { LoadingSkeleton } from "../loading-skeleton";

/**
 * H13 Analítica (spec 032c US1; redesigned in spec 038 US4): the house and the period beside the
 * title and kept in the address, four numbers, the opens per day, and under them what guests ask
 * about, «Red de comercios» and «Extras».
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

  let body: ReactNode;
  if (failed) body = <p className="alert alert-error">{errors("internal_error")}</p>;
  else if (!data) body = <LoadingSkeleton label={t("loading")} />;
  else {
    const query = filters.propertyId ? `?propertyId=${filters.propertyId}` : "";
    body = (
      <>
        {data.period.utcFallback ? <p className="alert alert-info">{t("utcNote")}</p> : null}
        {data.scope.kind === "property" && data.scope.removed ? (
          <p className="alert alert-warning">{t("removedNote")}</p>
        ) : null}
        <AnalyticsTiles
          locale={locale}
          data={data}
          format={format}
          questionsHref={`/${locale}/questions${query}`}
        />
        <section className="card screen-card" aria-label={t("sections.opens")}>
          <DailyLineChart locale={locale} days={data.opensByDay} format={format} />
        </section>
        <div className="analytics-columns">
          <TopicsCard topics={data.topics} format={format} />
          <NetworkCard locale={locale} data={data} format={format} />
          <ExtrasCard locale={locale} data={data} format={format} />
        </div>
      </>
    );
  }

  return (
    <section aria-labelledby={`${id}-title`} className="analytics">
      <PageHeader
        title={t("title")}
        titleId={`${id}-title`}
        help={t("intro")}
        action={
          <>
            <select
              aria-label={t("propertyLabel")}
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
            <Segmented
              label={t("periodLabel")}
              options={PERIODS.map((period) => ({ key: period, name: t(`periods.${period}`) }))}
              value={filters.period}
              onChange={(period) => choose({ ...filters, period })}
            />
          </>
        }
      />
      <div aria-live="polite" aria-busy={!data && !failed}>
        {body}
      </div>
    </section>
  );
}
