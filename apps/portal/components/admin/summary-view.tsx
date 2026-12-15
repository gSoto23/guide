"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { AdminSummary } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { withDemo } from "@/lib/admin/demo";
import { formatColones, formatMonth } from "@/lib/provider/format";
import { BarList } from "../analytics/bar-list";
import { PageHeader } from "../shell/page-header";
import { useAdminAccessCheck } from "./admin-actions";
import { IncludeDemo } from "./demo";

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
  const money = (amount: number) => formatColones(locale, amount);
  const href = (path: string) => `/${locale}${path}`;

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
  const pendingRows = data
    ? [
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
      ]
    : [];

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
      {data ? (
        <div className="account-search">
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
      <IncludeDemo checked={includeDemo} onChange={setIncludeDemo} counted />
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!data && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {data ? (
        <>
          <ul className="metric-grid summary-tiles" aria-label={t("tiles.label")}>
            <li className="metric card">
              <span className="metric-label">{t("tiles.purchases")}</span>
              <span className="metric-value">{data.tiles.purchases}</span>
            </li>
            <li className="metric card">
              <span className="metric-label">{t("tiles.sales")}</span>
              <span className="metric-value">{money(data.tiles.salesCrc)}</span>
            </li>
            <li className="metric card">
              <span className="metric-label">{t("tiles.commission")}</span>
              <span className="metric-value">{money(data.tiles.commissionCrc)}</span>
            </li>
            <li className="metric card">
              <span className="metric-label">{t("tiles.businesses")}</span>
              <span className="metric-value">
                {t("tiles.businessesValue", {
                  active: data.tiles.businessesActive,
                  total: data.tiles.businessesInNetwork,
                })}
              </span>
            </li>
          </ul>
          <div className="summary-columns">
            <section className="card" aria-labelledby="summary-pending">
              <h2 id="summary-pending">{t("pending.title")}</h2>
              <p className="muted">{t("pending.help")}</p>
              <ul className="summary-pending">
                {pendingRows.map((row) => (
                  <li key={row.key}>
                    <Link href={href(row.path)}>
                      {t(`pending.${row.key}` as "pending.overdue")}
                    </Link>
                    <span className={row.count > 0 ? undefined : "muted"}>
                      {row.count > 0 ? row.detail : t("pending.none")}
                    </span>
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
      ) : null}
    </section>
  );
}
