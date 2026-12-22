"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { AdminSummary } from "@guidesk/contracts";
import { chat, chevron, Icon, info, layers, person, shield, bag, type IconData } from "@guidesk/ui";
import { apiFetch } from "@/lib/api";
import {
  formatColones,
  formatMonth,
  formatMonthTitle,
  formatMonthName,
  formatPercent,
  formatShortDay,
} from "@/lib/provider/format";
import { StatTile, StatTiles } from "../stat-tile";
import { BarList } from "../analytics/bar-list";
import { PageHeader } from "../shell/page-header";
import { useAdminAccessCheck } from "./admin-actions";

/**
 * «Resumen» (spec 033 US1, screen A1; spec 039 drawings 01 and 12): the month of the network by
 * the purchases' time in Costa Rica, what waits for staff now with a link to each, the sales by
 * business and how the commission is shared between Guidesk and the hosts.
 */
export function SummaryView({ locale }: { locale: string }) {
  const t = useTranslations("admin.summary");
  const monthId = useId();
  const [month, setMonth] = useState<string | null>(null);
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
      const next = await apiFetch<AdminSummary>(`/api/v1/admin/summary${query}`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setData(next);
      setFailed(false);
    } catch (caught) {
      if (controller.signal.aborted) return;
      setFailed(true);
      await checkAccess(caught);
    }
  }, [month, checkAccess]);

  useEffect(() => {
    void load();
    return () => pending.current?.abort();
  }, [load]);

  return (
    <section aria-labelledby="summary-title">
      <PageHeader
        title={t("title")}
        titleId="summary-title"
        help={
          data
            ? data.asOfDay === null
              ? t("subtitle", { month: formatMonth(locale, data.month) })
              : t("subtitleToday", {
                  month: formatMonthName(locale, data.month),
                  day: data.asOfDay,
                })
            : undefined
        }
        action={
          data ? (
            <div className="field admin-month">
              <label htmlFor={monthId} className="visually-hidden">
                {t("month")}
              </label>
              <select
                id={monthId}
                value={data.month}
                onChange={(event) => setMonth(event.target.value)}
              >
                {data.months.map((option) => (
                  <option key={option} value={option}>
                    {formatMonthTitle(locale, option)}
                  </option>
                ))}
              </select>
            </div>
          ) : undefined
        }
      />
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

interface Task {
  key: string;
  icon: IconData;
  path: string;
  title: string;
  detail: string | null;
  action: string;
  /** Work that waits: the amber icon of the drawing. */
  due: boolean;
}

/** «Por atender» (FR-004): only what waits now, each one a link to its list. */
function pendingTasks(
  t: ReturnType<typeof useTranslations<"admin.summary">>,
  rule: ReturnType<typeof useTranslations<"admin.audit.warnings.rules">>,
  locale: string,
  pending: AdminSummary["pending"],
): Task[] {
  const money = (amount: number) => formatColones(locale, amount);
  const list = new Intl.ListFormat(locale === "en" ? "en-US" : "es-CR", { type: "conjunction" });
  const tasks: Task[] = [];
  const { overdue, invoices, latestWarning, oldestMissing, cardFailed } = pending;
  if (overdue.count > 0) {
    const more = overdue.businessCount - overdue.businesses.length;
    const names =
      more > 0
        ? t("pending.namesMore", { names: overdue.businesses.join(", "), count: more })
        : list.format(overdue.businesses);
    tasks.push({
      key: "overdue",
      icon: layers,
      // The oldest overdue month, so its statement is in the list «Cobros» opens on.
      path: overdue.month ? `/admin/collections?month=${overdue.month}` : "/admin/collections",
      title: t("pending.overdue", { count: overdue.count }),
      detail: t("pending.overdueDetail", { names, total: money(overdue.totalCrc) }),
      action: t("pending.overdueAction"),
      due: true,
    });
  }
  if (invoices.count > 0) {
    const other = invoices.flagged - invoices.away;
    const detail = [
      invoices.away > 0 ? t("pending.away", { count: invoices.away }) : null,
      other > 0 ? t("pending.odd", { count: other }) : null,
    ].filter((part): part is string => part !== null);
    tasks.push({
      key: "invoices",
      icon: shield,
      path: "/admin/purchases/invoices",
      title: t("pending.invoices", { count: invoices.count }),
      detail: detail.length > 0 ? detail.join(" · ") : null,
      action: t("pending.invoicesAction"),
      due: true,
    });
  }
  if (pending.warnings > 0) {
    const detail = latestWarning?.detail;
    tasks.push({
      key: "warnings",
      icon: info,
      path: "/admin/purchases/warnings",
      title: t("pending.warnings", { count: pending.warnings }),
      detail:
        latestWarning && detail
          ? rule(latestWarning.rule, {
              count:
                latestWarning.rule === "points_shortfall"
                  ? (detail.missingPoints ?? 0)
                  : (detail.purchases ?? 0),
              minutes: detail.minutes ?? 0,
              day: detail.day ? formatShortDay(locale, detail.day) : "",
            })
          : null,
      action: t("pending.warningsAction"),
      due: true,
    });
  }
  if (pending.missing > 0) {
    tasks.push({
      key: "missing",
      icon: chat,
      path: "/admin/purchases/missing",
      title: t("pending.missing", { count: pending.missing }),
      detail: oldestMissing
        ? t("pending.missingDetail", {
            business: oldestMissing.business,
            amount: money(oldestMissing.approxAmountCrc),
          })
        : null,
      action: t("pending.missingAction", { count: pending.missing }),
      due: true,
    });
  }
  if (pending.notRegistering > 0) {
    tasks.push({
      key: "notRegistering",
      icon: bag,
      path: "/admin/purchases/warnings#not-registering",
      title: t("pending.notRegistering", { count: pending.notRegistering }),
      detail: t("pending.notRegisteringDetail"),
      action: t("pending.warningsAction"),
      due: true,
    });
  }
  if (cardFailed.count > 0) {
    const first = cardFailed.first;
    tasks.push({
      key: "cardFailed",
      icon: person,
      path:
        cardFailed.count === 1 && first
          ? `/admin/accounts?account=${encodeURIComponent(first.workspaceId)}`
          : "/admin/accounts?status=card_failed",
      title: t("pending.cardFailed", { count: cardFailed.count }),
      detail: first
        ? first.nextAttemptOn
          ? t("pending.cardFailedNext", {
              name: first.name,
              day: formatShortDay(locale, first.nextAttemptOn),
            })
          : first.name
        : null,
      action: t("pending.cardFailedAction", { count: cardFailed.count }),
      due: false,
    });
  }
  return tasks;
}

/**
 * The month's figures (FR-002 to FR-006; spec 039 drawing 01): the four numbers, «Por atender»
 * with a link to each list, and the sales by business with the commission's split. Rendered from
 * the answer alone.
 */
export function SummaryFigures({ locale, data }: { locale: string; data: AdminSummary }) {
  const t = useTranslations("admin.summary");
  const rule = useTranslations("admin.audit.warnings.rules");
  const money = (amount: number) => formatColones(locale, amount);
  const { tiles } = data;
  const tasks = pendingTasks(t, rule, locale, data.pending);
  const network = [
    tiles.businessesWarned > 0 ? t("tiles.warned", { count: tiles.businessesWarned }) : null,
    tiles.businessesIncomplete > 0
      ? t("tiles.incomplete", { count: tiles.businessesIncomplete })
      : null,
  ].filter((part): part is string => part !== null);
  const commission = data.split.guideskCrc + data.split.hostCrc;

  return (
    <>
      <StatTiles label={t("tiles.label")} roomy joined>
        <StatTile
          label={t("tiles.sales")}
          value={money(tiles.salesCrc)}
          period={t("tiles.purchases", { count: tiles.purchases })}
        />
        <StatTile
          label={t("tiles.commission")}
          value={money(tiles.commissionCrc)}
          period={
            tiles.salesCrc > 0
              ? t("tiles.share", {
                  percent: formatPercent(
                    locale,
                    Math.round((tiles.commissionCrc / tiles.salesCrc) * 10_000),
                  ),
                })
              : undefined
          }
        />
        <StatTile
          label={t("tiles.businesses")}
          value={t("tiles.businessesValue", {
            active: tiles.businessesActive - tiles.businessesIncomplete,
            total: tiles.businessesInNetwork,
          })}
          period={network.length > 0 ? network.join(", ") : undefined}
        />
        <StatTile
          label={t("tiles.accounts")}
          value={new Intl.NumberFormat(locale).format(tiles.hostAccounts)}
          period={t("tiles.houses", { count: tiles.hostProperties })}
        />
      </StatTiles>
      <div className="home-columns summary-columns">
        <section className="card screen-card" aria-labelledby="summary-pending">
          <div className="screen-card-head">
            <h2 id="summary-pending">{t("pending.title")}</h2>
            <span className="muted summary-today">{t("pending.today")}</span>
          </div>
          {tasks.length === 0 ? <p className="muted">{t("pending.none")}</p> : null}
          {tasks.length > 0 ? (
            <ul className="home-rows">
              {tasks.map((task) => (
                <li key={task.key}>
                  <Link className="home-task" href={`/${locale}${task.path}`}>
                    <span
                      className={task.due ? "home-task-icon summary-due" : "home-task-icon"}
                      aria-hidden="true"
                    >
                      <Icon data={task.icon} size={20} />
                    </span>
                    <span className="home-task-text">
                      <span className="home-task-title">{task.title}</span>
                      {task.detail ? <span className="home-task-detail">{task.detail}</span> : null}
                    </span>
                    <span className="button button-small button-secondary home-task-action">
                      {task.action}
                    </span>
                    <Icon data={chevron} size={18} className="home-task-chevron" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
        <section className="card screen-card" aria-labelledby="summary-sales">
          <h2 id="summary-sales">{t("sales.title")}</h2>
          <BarList
            label={t("sales.title")}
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
          {commission > 0 ? (
            <div className="summary-split">
              <h3>{t("split.title")}</h3>
              <span className="summary-split-bar" aria-hidden="true">
                <span style={{ flexGrow: data.split.guideskCrc }} />
                <span style={{ flexGrow: data.split.hostCrc }} />
              </span>
              <p>
                <span>
                  {t("split.guidesk")} <strong>{money(data.split.guideskCrc)}</strong>
                </span>
                <span>
                  {t("split.hosts")} <strong>{money(data.split.hostCrc)}</strong>
                </span>
              </p>
            </div>
          ) : null}
        </section>
      </div>
    </>
  );
}
