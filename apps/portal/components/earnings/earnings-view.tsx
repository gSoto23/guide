"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import type { EarningRow, HostEarnings, PayoutDetailsSummary } from "@guidesk/contracts";
import { focusSoon } from "@/lib/admin/focus";
import { earningsMonths, earningStatusClass, MIN_PAYOUT_CRC } from "@/lib/earnings";
import { costaRicaToday } from "@/lib/money";
import { formatColones, formatLongDay, formatMonth, formatShortDay } from "@/lib/provider/format";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { PageHeader } from "../shell/page-header";

/** The form, with its checks, loads only when the host opens it. */
const PayoutDetailsForm = dynamic(
  () => import("./payout-details-form").then((module) => module.PayoutDetailsForm),
  { ssr: false },
);

const ROWS_LIMIT = 500;

/**
 * «Ganancias» (spec 031 US3, screen H12; FR-023, FR-024): the month's tiles, the guests' purchases
 * with the host's share and its status (a table from 1024 px, stacked rows below), the saved payout
 * method as a masked hint, and how payouts work. Owners and admins only; an invitado sees the
 * no-access view, and the API refuses them too.
 */
export function EarningsView({ locale }: { locale: string }) {
  const t = useTranslations("earnings");
  const workspace = useWorkspace();
  const monthId = useId();
  const today = costaRicaToday();
  const months = earningsMonths(today);
  const [month, setMonth] = useState(months[0]!);
  const [data, setData] = useState<HostEarnings | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const api = workspace?.canManage ? workspace.api : null;
  const money = (amount: number) => formatColones(locale, amount);

  useEffect(() => {
    if (!api) return;
    const controller = new AbortController();
    setFailed(false);
    api
      .get<HostEarnings>(`/earnings?month=${month}`, controller.signal)
      .then(setData)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [api, month]);

  if (!workspace) return <LoadingSkeleton label={t("loading")} />;
  if (!workspace.canManage) {
    return (
      <>
        <h1>{t("title")}</h1>
        <p className="alert alert-info" role="status">
          {t("noAccess")}
        </p>
      </>
    );
  }

  const status = (row: EarningRow) => (
    <span className={earningStatusClass(row.status)}>
      {t(`status.${row.status}`, {
        date: formatShortDay(locale, row.paidOn ?? row.payoutOn ?? today),
      })}
    </span>
  );
  const house = (row: EarningRow) => row.property?.name ?? t("houseRemoved");
  const day = (row: EarningRow) => formatShortDay(locale, costaRicaToday(new Date(row.earnedAt)));
  const current = data?.month === month ? data : null;
  const detailsSaved = (details: PayoutDetailsSummary) => {
    setData((previous) => (previous ? { ...previous, details } : previous));
    setEditing(false);
    setSaved(true);
    focusSoon("payout-details-open");
  };

  return (
    <section aria-labelledby="earnings-title">
      <PageHeader title={t("title")} titleId="earnings-title" help={t("subtitle")} />
      <div className="account-search">
        <label htmlFor={monthId}>{t("month")}</label>
        <select id={monthId} value={month} onChange={(event) => setMonth(event.target.value)}>
          {months.map((option) => (
            <option key={option} value={option}>
              {formatMonth(locale, option)}
            </option>
          ))}
        </select>
      </div>
      {failed ? (
        <p className="alert alert-error" role="alert">
          {t("loadFailed")}
        </p>
      ) : null}
      {!current && !failed ? <LoadingSkeleton label={t("loading")} /> : null}
      {current ? (
        <>
          <div className="metric-grid">
            <div className="metric">
              <p className="metric-label">
                {t("tiles.generated", { month: formatMonth(locale, current.month) })}
              </p>
              <p className="metric-value">{money(current.tiles.generatedCrc)}</p>
              <p className="muted">
                {t("tiles.generatedSub", { count: current.tiles.generatedCount })}
              </p>
            </div>
            <div className="metric">
              <p className="metric-label">{t("tiles.next")}</p>
              <p className="metric-value">
                {current.tiles.next ? money(current.tiles.next.amountCrc) : "—"}
              </p>
              <p className="muted">
                {!current.tiles.next
                  ? t("tiles.nextNone")
                  : current.tiles.next.rollsOver
                    ? t("tiles.nextRolls", { minimum: money(MIN_PAYOUT_CRC) })
                    : t("tiles.nextOn", {
                        date: formatLongDay(locale, current.tiles.next.payoutOn),
                      })}
              </p>
            </div>
            <div className="metric">
              <p className="metric-label">{t("tiles.paid", { year: today.slice(0, 4) })}</p>
              <p className="metric-value">{money(current.tiles.paidThisYearCrc)}</p>
              <p className="muted">
                {t("tiles.paidSub", { count: current.tiles.paidThisYearCount })}
              </p>
            </div>
          </div>
          <h2>{t("purchases")}</h2>
          {current.rows.length === 0 ? <p className="muted">{t("empty")}</p> : null}
          {current.rows.length > 0 ? (
            <>
              <div className="table-scroll ledger-table">
                <table className="data-table">
                  <caption className="visually-hidden">{t("purchases")}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t("columns.date")}</th>
                      <th scope="col">{t("columns.house")}</th>
                      <th scope="col">{t("columns.business")}</th>
                      <th scope="col">{t("columns.purchase")}</th>
                      <th scope="col">{t("columns.share")}</th>
                      <th scope="col">{t("columns.status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {current.rows.map((row) => (
                      <tr key={row.purchaseId}>
                        <td>{day(row)}</td>
                        <td>{house(row)}</td>
                        <th scope="row">{row.business.name}</th>
                        <td>{money(row.purchaseCrc)}</td>
                        <td>{money(row.shareCrc)}</td>
                        <td>{status(row)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="ledger-rows">
                {current.rows.map((row) => (
                  <li key={row.purchaseId} className="ledger-row account-row">
                    <div>
                      <p className="ledger-row-name">{row.business.name}</p>
                      <p className="muted">
                        {day(row)} ·{" "}
                        {t("rowSummary", {
                          house: house(row),
                          purchase: money(row.purchaseCrc),
                          share: money(row.shareCrc),
                        })}
                      </p>
                      {status(row)}
                    </div>
                  </li>
                ))}
              </ul>
              {current.rows.length >= ROWS_LIMIT ? <p className="muted">{t("capped")}</p> : null}
            </>
          ) : null}
          <section className="card" aria-labelledby="earnings-details">
            <h2 id="earnings-details">{t("details.title")}</h2>
            {current.details ? (
              <>
                <p>{t("details.saved", { hint: current.details.hint })}</p>
                <p className="muted">
                  {t("details.savedNote", {
                    other: t(
                      current.details.method === "iban" ? "details.sinpe_movil" : "details.iban",
                    ),
                  })}
                </p>
              </>
            ) : (
              <p>{t("details.none")}</p>
            )}
            {saved ? (
              <p className="alert alert-success" role="status">
                {t("details.savedNotice")}
              </p>
            ) : null}
            <div className="actions">
              <button
                type="button"
                className="button button-secondary"
                data-focus="payout-details-open"
                onClick={() => {
                  setSaved(false);
                  setEditing(true);
                }}
              >
                {current.details ? t("details.change") : t("details.add")}
              </button>
            </div>
          </section>
        </>
      ) : null}
      {editing && api ? (
        <PayoutDetailsForm
          api={api}
          onSaved={detailsSaved}
          onCancel={() => {
            setEditing(false);
            focusSoon("payout-details-open");
          }}
        />
      ) : null}
      <section className="card" aria-labelledby="earnings-rules">
        <h2 id="earnings-rules">{t("rules.title")}</h2>
        <ul>
          <li>{t("rules.earn")}</li>
          <li>{t("rules.when")}</li>
          <li>{t("rules.day")}</li>
          <li>{t("rules.minimum", { minimum: money(MIN_PAYOUT_CRC) })}</li>
        </ul>
      </section>
    </section>
  );
}
