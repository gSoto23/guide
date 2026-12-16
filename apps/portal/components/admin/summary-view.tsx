"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { AdminSummary } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { withDemo } from "@/lib/admin/demo";
import { formatColones, formatMonth } from "@/lib/provider/format";
import { StatTile, StatTiles } from "../stat-tile";
import { BarList } from "../analytics/bar-list";
import { PageHeader } from "../shell/page-header";
import { useAdminAccessCheck } from "./admin-actions";
import { AdminFilters } from "./demo";

/**
 * «Resumen» (spec 033 US1, screen A1; FR-001 to FR-007): the month of the network by the
 * purchases' time in Costa Rica, what waits for staff now with a link to each, the sales by
 * business and the split between hosts and Guidesk.
 */
export function SummaryView({ locale }: { locale: string }) {
  const t = useTranslations("admin.summary");
  const monthId = useId();
  const [month, setMonth] = useState<string | null>(null);
  const [includeDemo, setIncludeDemo] = useState(false);
  const [data, setData] = useState<AdminSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const checkAccess = useAdminAccessCheck();
  const pending = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const query = month ? `?month=${month}` : "";
      const next = await apiFetch<AdminSummary>(
        withDemo(`/api/v1/admin/summary${query}`, includeDemo),
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      setData(next);
      setFailed(false);
    } catch (caught) {
      if (controller.signal.aborted) return;
      setFailed(true);
      await checkAccess(caught);
    }
  }, [month, includeDemo, checkAccess]);

  useEffect(() => {
    void load();
    return () => pending.current?.abort();
  }, [load]);

  const monthLabel = data ? formatMonth(locale, data.month) : "";

  return (
    <section aria-labelledby="summary-title">
      <PageHeader
        title={t("title")}
        titleId="summary-title"
        help={
          data
            ? data.asOfDay === null
              ? t("subtitle", { month: monthLabel })
              : t("subtitleToday", { month: monthLabel, day: data.asOfDay })
            : undefined
        }
      />
      <AdminFilters includeDemo={includeDemo} onIncludeDemo={setIncludeDemo}>
        {data ? (
          <div className="field">
            <label htmlFor={monthId}>{t("month")}</label>
            <select
              id={monthId}
              value={data.month}
              onChange={(event) => setMonth(event.target.value)}
            >
              {data.months.map((option) => (
                <option key={option} value={option}>
                  {formatMonth(locale, option)}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </AdminFilters>
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!data && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {data ? <SummaryFigures locale={locale} data={data} /> : null}
    </section>
  );
}

/**
 * The month's figures (FR-002 to FR-006): the tiles, «Pendientes» with a link to each list, and
 * the sales by business with the split. Rendered from the answer alone.
 */
export function SummaryFigures({ locale, data }: { locale: string; data: AdminSummary }) {
  const t = useTranslations("admin.summary");
  const money = (amount: number) => formatColones(locale, amount);
  const href = (path: string) => `/${locale}${path}`;
  const monthLabel = formatMonth(locale, data.month);
  const pendingRows = [
    {
      key: "overdue",
      count: data.pending.overdue.count,
      path: "/admin/collections",
      detail: t("pending.overdueDetail", {
        count: data.pending.overdue.count,
        total: money(data.pending.overdue.totalCrc),
      }),
    },
    {
      key: "warnings",
      count: data.pending.warnings,
      path: "/admin/purchases/warnings",
      detail: t("pending.warningsDetail", { count: data.pending.warnings }),
    },
    {
      key: "invoices",
      count: data.pending.invoices.count,
      path: "/admin/purchases/invoices",
      detail: t("pending.invoicesDetail", {
        count: data.pending.invoices.count,
        flagged: data.pending.invoices.flagged,
      }),
    },
    {
      key: "missing",
      count: data.pending.missing,
      path: "/admin/purchases/missing",
      detail: t("pending.missingDetail", { count: data.pending.missing }),
    },
    {
      key: "notRegistering",
      count: data.pending.notRegistering,
      path: "/admin/purchases/warnings#not-registering",
      detail: t("pending.notRegisteringDetail", { count: data.pending.notRegistering }),
    },
  ];

  return (
    <>
      <StatTiles label={t("tiles.label")}>
        <StatTile
          label={t("tiles.purchases")}
          value={String(data.tiles.purchases)}
          period={monthLabel}
        />
        <StatTile label={t("tiles.sales")} value={money(data.tiles.salesCrc)} period={monthLabel} />
        <StatTile
          label={t("tiles.commission")}
          value={money(data.tiles.commissionCrc)}
          period={monthLabel}
        />
        <StatTile
          label={t("tiles.businesses")}
          value={t("tiles.businessesValue", {
            active: data.tiles.businessesActive,
            total: data.tiles.businessesInNetwork,
          })}
        />
      </StatTiles>
      <div className="summary-columns">
        <section className="card" aria-labelledby="summary-pending">
          <h2 id="summary-pending">{t("pending.title")}</h2>
          <p className="muted">{t("pending.help")}</p>
          {/* Spec 035 FR-029: rows with a count badge; the ones with work stand out. */}
          <ul className="summary-pending">
            {pendingRows.map((row) => (
              <li key={row.key} className={row.count > 0 ? "is-due" : undefined}>
                <Link href={href(row.path)} className="summary-pending-row">
                  <span className="summary-pending-text">
                    <span className="summary-pending-name">
                      {t(`pending.${row.key}` as "pending.overdue")}
                    </span>
                    <span className="muted">{row.count > 0 ? row.detail : t("pending.none")}</span>
                  </span>
                  <span className={row.count > 0 ? "badge badge-waiting" : "badge"}>
                    {row.count}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="card" aria-labelledby="summary-sales">
          <h2 id="summary-sales">{t("sales.title", { month: monthLabel })}</h2>
          <BarList
            label={t("sales.title", { month: monthLabel })}
            empty={data.asOfDay === null ? t("sales.emptyPast") : t("sales.emptyCurrent")}
            rows={[
              ...data.sales.top.map((row) => ({
                key: row.business.id,
                name: row.business.name,
                value: row.salesCrc,
                display: money(row.salesCrc),
              })),
              ...(data.sales.others
                ? [
                    {
                      key: "others",
                      name: t("sales.others", { count: data.sales.others.count }),
                      value: data.sales.others.salesCrc,
                      display: money(data.sales.others.salesCrc),
                    },
                  ]
                : []),
            ]}
          />
          <p className="muted">
            {t("split", {
              host: money(data.split.hostCrc),
              guidesk: money(data.split.guideskCrc),
            })}
          </p>
        </section>
      </div>
    </>
  );
}
