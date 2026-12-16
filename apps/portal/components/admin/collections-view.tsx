"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { AdminCollections, AdminStatementRow } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { isUnpaid, statementDisplayClass } from "@/lib/admin/collections";
import { withDemo } from "@/lib/admin/demo";
import { closedMonths, costaRicaToday } from "@/lib/money";
import { formatColones, formatLongDay, formatMonth, formatShortDay } from "@/lib/provider/format";
import { PageHeader } from "../shell/page-header";
import { StatTile, StatTiles } from "../stat-tile";
import { useAdminAccessCheck } from "./admin-actions";
import { BillingStartForm } from "./billing-start";
import { AdminFilters, DemoBadge } from "./demo";
import { CallDialog, MarkPaidDialog, UndoPaymentDialog } from "./statement-dialogs";

type Dialog = { kind: "pay" | "undo" | "call"; row: AdminStatementRow } | null;

/**
 * «Cobros a comercios» (spec 031 US2, screen A5; FR-011 to FR-017): the month's tiles, its
 * statements with what needs staff first (a table from 1024 px, stacked rows below), recording a
 * payment or a call, undoing a payment, and the accounting export. Invoice references are simulated
 * until OQ-01.
 */
export function CollectionsPage({ locale }: { locale: string }) {
  const t = useTranslations("admin.collections");
  const monthId = useId();
  const months = closedMonths(costaRicaToday());
  const [month, setMonth] = useState(months[0]!);
  const [includeDemo, setIncludeDemo] = useState(false);
  const [data, setData] = useState<AdminCollections | null>(null);
  const [failed, setFailed] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const checkAccess = useAdminAccessCheck();
  const pending = useRef<AbortController | null>(null);
  const money = (amount: number) => formatColones(locale, amount);

  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const next = await apiFetch<AdminCollections>(
        withDemo(`/api/v1/admin/collections?month=${month}`, includeDemo),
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

  const status = (row: AdminStatementRow) => (
    <span className={statementDisplayClass(row.display)}>
      {t(`display.${row.display}`, {
        date: formatShortDay(locale, row.paidOn ?? row.dueOn),
      })}
    </span>
  );
  const notes = (row: AdminStatementRow) => (
    <>
      {row.display === "overdue" || row.display === "call" ? (
        <span className="muted">{t("reminders", { count: row.reminders })}</span>
      ) : null}
      {row.call ? (
        <span className="muted">
          {t("called", {
            date: formatShortDay(locale, costaRicaToday(new Date(row.call.at))),
            name: row.call.by,
            note: row.call.note,
          })}
        </span>
      ) : null}
      {!row.hasOwnerEmail ? <span className="muted">{t("noOwner")}</span> : null}
    </>
  );
  const actions = (row: AdminStatementRow) => (
    <div className="row-actions">
      {isUnpaid(row.display) ? (
        <button
          type="button"
          className="button button-secondary"
          onClick={() => setDialog({ kind: "pay", row })}
        >
          {row.totalCrc < 0 ? t("markGuideskPaid") : t("markPaid")}
          <span className="visually-hidden"> {row.business.name}</span>
        </button>
      ) : null}
      {row.display === "overdue" || row.display === "call" ? (
        <button
          type="button"
          className="button button-quiet"
          onClick={() => setDialog({ kind: "call", row })}
        >
          {t("recordCall")}
          <span className="visually-hidden"> {row.business.name}</span>
        </button>
      ) : null}
      {row.status === "paid" && row.paidMethod !== "none" ? (
        <button
          type="button"
          className="button button-quiet"
          onClick={() => setDialog({ kind: "undo", row })}
        >
          {t("undo")}
          <span className="visually-hidden"> {row.business.name}</span>
        </button>
      ) : null}
    </div>
  );
  const replaced = (next: AdminStatementRow) => {
    setDialog(null);
    void load();
    return next;
  };

  return (
    <section aria-labelledby="collections-title">
      <PageHeader title={t("title")} titleId="collections-title" help={t("help")} />
      <AdminFilters includeDemo={includeDemo} onIncludeDemo={setIncludeDemo}>
        <div className="field">
          <label htmlFor={monthId}>{t("month")}</label>
          <select id={monthId} value={month} onChange={(event) => setMonth(event.target.value)}>
            {months.map((option) => (
              <option key={option} value={option}>
                {formatMonth(locale, option)}
              </option>
            ))}
          </select>
        </div>
      </AdminFilters>
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!data && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {data ? (
        <>
          {/* Spec 035 (review D): one message for an empty month, not two. */}
          {data.issuedOn ? (
            <p className="muted">{t("issued", { date: formatLongDay(locale, data.issuedOn) })}</p>
          ) : data.statements.length > 0 ? (
            <p className="muted">{t("notIssued")}</p>
          ) : null}
          <StatTiles>
            {(["commissions", "collected", "overdue"] as const).map((key) => (
              <StatTile
                key={key}
                label={t(`tiles.${key}`, { count: data.tiles[key].count })}
                value={money(data.tiles[key].amountCrc)}
                period={formatMonth(locale, data.month)}
              />
            ))}
          </StatTiles>
          {data.statements.length === 0 ? (
            <p className="muted">{data.issuedOn ? t("empty") : t("notIssued")}</p>
          ) : null}
          {data.statements.length > 0 ? (
            <>
              <div className="table-scroll ledger-table">
                <table className="data-table">
                  <caption className="visually-hidden">{t("title")}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t("columns.business")}</th>
                      <th scope="col" className="num">
                        {t("columns.commission")}
                      </th>
                      <th scope="col" className="num">
                        {t("columns.credits")}
                      </th>
                      <th scope="col" className="num">
                        {t("columns.total")}
                      </th>
                      <th scope="col">{t("columns.status")}</th>
                      <th scope="col" className="row-actions">
                        <span className="visually-hidden">{t("columns.actions")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.statements.map((row) => (
                      <tr key={row.id}>
                        <th scope="row" className="account-cell">
                          {row.business.name}
                          {row.demo ? <DemoBadge /> : null}
                          <span className="muted">{row.invoiceReference}</span>
                        </th>
                        <td className="num">{money(row.commissionCrc)}</td>
                        <td className="num">
                          {row.creditsCrc > 0 ? money(-row.creditsCrc) : money(0)}
                        </td>
                        <td className="num">{money(row.totalCrc)}</td>
                        <td className="account-cell">
                          {status(row)}
                          {notes(row)}
                        </td>
                        <td className="row-actions">{actions(row)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="ledger-rows">
                {data.statements.map((row) => (
                  <li key={row.id} className="ledger-row account-row">
                    <div>
                      <p className="ledger-row-name">
                        {row.business.name} {row.demo ? <DemoBadge /> : null}
                      </p>
                      <p className="muted">
                        {t("rowSummary", {
                          commission: money(row.commissionCrc),
                          credits: money(row.creditsCrc > 0 ? -row.creditsCrc : 0),
                          total: money(row.totalCrc),
                        })}
                      </p>
                      {status(row)}
                      <p className="account-cell">{notes(row)}</p>
                    </div>
                    {actions(row)}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <div className="actions">
            {/* The export holds real statements only (spec 031b FR-021): none, nothing to export. */}
            {data.statements.some((row) => !row.demo) ? (
              <a
                className="button button-secondary"
                href={`/api/v1/admin/collections/export?month=${data.month}`}
                download
              >
                {t("export")}
              </a>
            ) : (
              <button type="button" className="button button-secondary" disabled>
                {t("export")}
              </button>
            )}
          </div>
        </>
      ) : null}
      <section className="card" aria-labelledby="collections-reminders">
        <h2 id="collections-reminders">{t("remindersTitle")}</h2>
        <p>{t("remindersBody")}</p>
      </section>
      <section className="card" aria-labelledby="collections-invoice">
        <h2 id="collections-invoice">{t("invoiceTitle")}</h2>
        <p>{t("invoiceBody")}</p>
      </section>
      <BillingStartForm locale={locale} />
      {dialog?.kind === "pay" ? (
        <MarkPaidDialog
          row={dialog.row}
          locale={locale}
          onDone={replaced}
          onCancel={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "undo" ? (
        <UndoPaymentDialog row={dialog.row} onDone={replaced} onCancel={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === "call" ? (
        <CallDialog row={dialog.row} onDone={replaced} onCancel={() => setDialog(null)} />
      ) : null}
    </section>
  );
}
