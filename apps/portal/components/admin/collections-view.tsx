"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { AdminCollections, AdminStatementRow } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import {
  collectionTiles,
  isUnpaid,
  STATEMENT_FILTERS,
  missesOwnerEmail,
  statementDisplayClass,
  statementGroupOf,
  type StatementFilter,
} from "@/lib/admin/collections";
import { closedMonths, costaRicaToday } from "@/lib/money";
import {
  formatColones,
  formatMonthTitle,
  formatMonthName,
  formatShortDay,
} from "@/lib/provider/format";
import { PageHeader } from "../shell/page-header";
import { StatTile, StatTiles } from "../stat-tile";
import { useAdminAccessCheck } from "./admin-actions";
import { AdminFilters } from "./admin-filters";
import {
  CallDialog,
  MarkPaidDialog,
  StatementDialog,
  UndoPaymentDialog,
} from "./statement-dialogs";

type Dialog = { kind: "pay" | "undo" | "call" | "view"; row: AdminStatementRow } | null;

/**
 * «Cobros» (spec 031 US2, screen A5; FR-011 to FR-017; spec 039 drawing 06): what each business pays
 * Guidesk for a month. Three numbers, chips by state, and a table of sales, commission, redemptions
 * and total from 1024 px (stacked rows below); recording a payment or a call, «Ver» for a paid one
 * with its undo, and the accounting export. Invoice references are simulated until OQ-01.
 */
export function CollectionsPage({
  locale,
  initialMonth,
}: {
  locale: string;
  /** `?month=`, from «Resumen»'s overdue line: one of the picker's months, else the last one. */
  initialMonth?: string;
}) {
  const t = useTranslations("admin.collections");
  const monthId = useId();
  const months = closedMonths(costaRicaToday());
  const [month, setMonth] = useState(
    initialMonth && months.includes(initialMonth) ? initialMonth : months[0]!,
  );
  const [data, setData] = useState<AdminCollections | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<StatementFilter>("all");
  const [dialog, setDialog] = useState<Dialog>(null);
  const checkAccess = useAdminAccessCheck();
  const pending = useRef<AbortController | null>(null);
  const money = (amount: number) => formatColones(locale, amount);
  /** Redemptions and what Guidesk pays read as «− ₡9 500». */
  const signed = (amount: number) =>
    amount < 0 ? `−\u00a0${formatColones(locale, -amount)}` : money(amount);

  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const next = await apiFetch<AdminCollections>(`/api/v1/admin/collections?month=${month}`, {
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

  const statements = data?.statements ?? [];
  const tiles = collectionTiles(statements);
  const counts: Record<StatementFilter, number> = {
    all: statements.length,
    owed: 0,
    paid: 0,
    guidesk: 0,
  };
  for (const row of statements) counts[statementGroupOf(row.display)] += 1;
  const shown =
    filter === "all"
      ? statements
      : statements.filter((row) => statementGroupOf(row.display) === filter);

  /** The line under a state: reminders, the call, the due day, or the payment. */
  const detail = (row: AdminStatementRow): string | null => {
    if (row.call && (row.display === "overdue" || row.display === "call")) {
      return t("called", {
        date: formatShortDay(locale, costaRicaToday(new Date(row.call.at))),
        note: row.call.note,
      });
    }
    if (row.display === "call") return t("callNow", { count: row.reminders });
    if (row.display === "overdue") return t("reminders", { count: row.reminders });
    if (row.display === "due") return t("dueOn", { date: formatShortDay(locale, row.dueOn) });
    if ((row.display === "paid" || row.display === "guidesk_paid") && row.paidOn) {
      return row.paidMethod === "transfer" || row.paidMethod === "sinpe_movil"
        ? t("paidLine", {
            date: formatShortDay(locale, row.paidOn),
            method: t(`methods.${row.paidMethod}`),
          })
        : formatShortDay(locale, row.paidOn);
    }
    return null;
  };
  const status = (row: AdminStatementRow) => {
    const line = detail(row);
    const late = row.display === "overdue" || row.display === "call";
    return (
      <>
        <span className={statementDisplayClass(row.display)}>{t(`display.${row.display}`)}</span>
        {line ? <span className="muted">{line}</span> : null}
        {missesOwnerEmail(row) ? <span className="muted">{t("noOwner")}</span> : null}
        {late ? (
          <button
            type="button"
            className="button button-link collection-call"
            onClick={() => setDialog({ kind: "call", row })}
          >
            {t("recordCall")}
            <span className="visually-hidden"> {row.business.name}</span>
          </button>
        ) : null}
      </>
    );
  };
  const action = (row: AdminStatementRow) => {
    if (isUnpaid(row.display)) {
      const late = row.display === "overdue" || row.display === "call";
      return (
        <button
          type="button"
          className={`button button-small ${late ? "button-tint" : "button-secondary"}`}
          onClick={() => setDialog({ kind: "pay", row })}
        >
          {t("recordPayment")}
          <span className="visually-hidden"> {row.business.name}</span>
        </button>
      );
    }
    return (
      <button
        type="button"
        className="button button-link"
        onClick={() => setDialog({ kind: "view", row })}
      >
        {t("view")}
        <span className="visually-hidden"> {row.business.name}</span>
      </button>
    );
  };
  const replaced = (next: AdminStatementRow) => {
    setDialog(null);
    void load();
    return next;
  };

  const exportLink =
    statements.length > 0 && data ? (
      <a
        className="button button-secondary"
        href={`/api/v1/admin/collections/export?month=${data.month}`}
        download
      >
        {t("export")}
      </a>
    ) : (
      // No statements, nothing to export.
      <button type="button" className="button button-secondary" disabled>
        {t("export")}
      </button>
    );

  return (
    <section aria-labelledby="collections-title">
      <PageHeader
        title={t("title")}
        titleId="collections-title"
        help={t("help", { month: formatMonthName(locale, month) })}
        action={
          <div className="collections-actions">
            <div className="field admin-month">
              <label htmlFor={monthId} className="visually-hidden">
                {t("month")}
              </label>
              <select id={monthId} value={month} onChange={(event) => setMonth(event.target.value)}>
                {months.map((option) => (
                  <option key={option} value={option}>
                    {formatMonthTitle(locale, option)}
                  </option>
                ))}
              </select>
            </div>
            {exportLink}
          </div>
        }
      />
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!data && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {data && statements.length === 0 ? (
        // Spec 035 (review D): one message for an empty month, not two.
        <p className="muted">{data.issuedOn ? t("empty") : t("notIssued")}</p>
      ) : null}
      {data && statements.length > 0 ? (
        <>
          <StatTiles joined>
            <StatTile
              label={t("tiles.owed")}
              value={
                <span className={tiles.owed.late ? "collections-late" : undefined}>
                  {money(tiles.owed.amountCrc)}
                </span>
              }
              period={
                tiles.owed.count === 0 || !tiles.owed.dueOn
                  ? t("tiles.nothingOwed")
                  : t(tiles.owed.late ? "tiles.owedLate" : "tiles.owedDue", {
                      count: tiles.owed.count,
                      date: formatShortDay(locale, tiles.owed.dueOn),
                    })
              }
            />
            <StatTile
              label={t("tiles.collected")}
              value={money(tiles.collected.amountCrc)}
              period={t("tiles.businesses", { count: tiles.collected.count })}
            />
            <StatTile
              label={t("tiles.guidesk")}
              value={money(tiles.guidesk.amountCrc)}
              period={t("tiles.shops", { count: tiles.guidesk.count })}
            />
          </StatTiles>
          <AdminFilters>
            <div className="segmented" role="group" aria-label={t("filterLabel")}>
              {STATEMENT_FILTERS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {t(`filters.${value}`)} <span className="segmented-count">{counts[value]}</span>
                </button>
              ))}
            </div>
          </AdminFilters>
          {shown.length === 0 ? <p className="muted">{t("emptyFilter")}</p> : null}
          {shown.length > 0 ? (
            <>
              <div className="table-scroll ledger-table collections-table">
                <table className="data-table">
                  <caption className="visually-hidden">
                    {t("caption", { month: formatMonthTitle(locale, data.month) })}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">{t("columns.business")}</th>
                      <th scope="col" className="num">
                        {t("columns.sales")}
                      </th>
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
                    {shown.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">{row.business.name}</th>
                        <td className="num">{money(row.salesCrc)}</td>
                        <td className="num">{money(row.commissionCrc)}</td>
                        <td className="num">
                          {row.creditsCrc > 0 ? signed(-row.creditsCrc) : <NoAmount />}
                        </td>
                        <td className="num collections-total">{signed(row.totalCrc)}</td>
                        <td className="account-cell collections-status">{status(row)}</td>
                        <td className="row-actions">{action(row)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="ledger-rows">
                {shown.map((row) => (
                  <li key={row.id} className="ledger-row collections-row">
                    <div>
                      <p className="ledger-row-name">{row.business.name}</p>
                      <p className="muted">
                        {[
                          t("rowSales", { amount: money(row.salesCrc) }),
                          t("rowCommission", { amount: money(row.commissionCrc) }),
                          ...(row.creditsCrc > 0
                            ? [t("rowCredits", { amount: signed(-row.creditsCrc) })]
                            : []),
                        ].join(" · ")}
                      </p>
                      <p className="account-cell collections-status">{status(row)}</p>
                    </div>
                    <p className="collections-total">
                      <span className="visually-hidden">{t("columns.total")} </span>
                      {signed(row.totalCrc)}
                    </p>
                    <div className="row-actions">{action(row)}</div>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : null}
      <p className="muted collections-note">{t("remindersNote")}</p>
      {dialog?.kind === "pay" ? (
        <MarkPaidDialog
          row={dialog.row}
          locale={locale}
          onDone={replaced}
          onCancel={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "view" ? (
        <StatementDialog
          row={dialog.row}
          month={data?.month ?? month}
          locale={locale}
          onUndo={() => setDialog({ kind: "undo", row: dialog.row })}
          onClose={() => setDialog(null)}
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

/** «—» for no redemptions, read as «sin canjes». */
function NoAmount() {
  const t = useTranslations("admin.collections");
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="visually-hidden">{t("noCredits")}</span>
    </>
  );
}
