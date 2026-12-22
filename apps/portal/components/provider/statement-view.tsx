"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type {
  ProviderIssuedStatement,
  ProviderStatement,
  ProviderStatementAdjustment,
  ProviderStatementMonth,
  ProviderStatementMonths,
  ProviderStatementPurchase,
} from "@guidesk/contracts";
import { nextMonthOf } from "@guidesk/domain";
import { chevron, Icon } from "@guidesk/ui";
import { apiFetch } from "@/lib/api";
import { businessPath } from "@/lib/provider/api";
import {
  formatColones,
  formatMonth,
  formatMonthName,
  formatMonthTitle,
  formatPercent,
  formatShortDay,
  formatTime,
} from "@/lib/provider/format";
import { BackLink } from "../shell/back-link";
import { useProvider } from "./provider-context";
import { SumRows } from "./sum-rows";

type Load<T> = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: T };

/** A day `YYYY-MM-DD` of an instant in the business's time zone. */
function dayOf(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(iso));
}

function useLoad<T>(path: string | null) {
  const [state, setState] = useState<Load<T>>({ kind: "loading" });
  const load = useCallback(async () => {
    if (!path) return;
    setState({ kind: "loading" });
    try {
      setState({ kind: "ready", data: await apiFetch<T>(path) });
    } catch {
      setState({ kind: "error" });
    }
  }, [path]);
  useEffect(() => {
    void load();
  }, [load]);
  return { state, load };
}

/**
 * An issued statement's state as the Dueño reads it (spec 031 FR-008): Por pagar, Vencido, Pagado
 * el … por …, Guidesk te paga, Guidesk te pagó, or nothing to pay.
 */
function useIssuedStatus() {
  const t = useTranslations("provider.statement");
  const { locale } = useProvider();
  return (issued: ProviderIssuedStatement, totalCrc: number) => {
    const day = (date: string) => formatShortDay(locale, date);
    if (totalCrc === 0 || issued.paidMethod === "none") {
      return { label: t("statusSettled"), className: "badge badge-success" };
    }
    if (issued.status === "paid" && issued.paidOn) {
      return totalCrc < 0
        ? {
            label: t("statusGuideskPaid", { date: day(issued.paidOn) }),
            className: "badge badge-success",
          }
        : {
            label: t("statusPaid", {
              date: day(issued.paidOn),
              method: issued.paidMethod === "sinpe_movil" ? t("methodSinpe") : t("methodTransfer"),
            }),
            className: "badge badge-success",
          };
    }
    if (totalCrc < 0) return { label: t("statusGuideskPays"), className: "badge badge-neutral" };
    return issued.status === "overdue"
      ? {
          label: t("statusOverdue", { date: day(issued.dueOn) }),
          className: "badge badge-danger",
        }
      : { label: t("statusDue", { date: day(issued.dueOn) }), className: "badge badge-waiting" };
  };
}

/** Why an earlier month's purchase is on this statement (spec 031 FR-003, FR-004). */
function useAdjustmentNote() {
  const t = useTranslations("provider.statement");
  const { locale } = useProvider();
  return (line: ProviderStatementAdjustment) => {
    const month = formatMonth(locale, line.madeMonth);
    if (line.cancelled) return t("noteCancelled", { month });
    return line.note === "late" ? t("noteLate", { month }) : t("noteCorrection", { month });
  };
}

/** A Caja has no Estado (founder decision, 2026-12-10): it goes back to Validar. */
function useOwnerOnly(): boolean {
  const router = useRouter();
  const { locale, business } = useProvider();
  const owner = business.role === "owner";
  useEffect(() => {
    if (!owner) router.replace(`/${locale}/provider`);
  }, [locale, owner, router]);
  return owner;
}

/**
 * Estado (spec 029 P5, FR-033 to FR-037; spec 031 FR-008; spec 039 mockups), the Dueño's only:
 * what the month comes to so far, or a closed month (`month`) with its issued statement's state;
 * how it comes out (sales, the commission and its rate, the souvenirs' credits); the month's
 * purchases with their commission; earlier purchases it bills; and the months before. Never the
 * split between Guidesk and the host. A Caja has no Estado.
 */
export function StatementPage({ month }: { month?: string }) {
  const t = useTranslations("provider.statement");
  const provider = useTranslations("provider");
  const { locale, business } = useProvider();
  const owner = useOwnerOnly();
  const query = month ? `?month=${month}` : "";
  const { state, load } = useLoad<ProviderStatement>(
    owner ? businessPath(business.businessId, `/statement${query}`) : null,
  );
  const months = useLoad<ProviderStatementMonths>(
    owner ? businessPath(business.businessId, "/statement/months") : null,
  );

  if (!owner) return null;
  if (state.kind === "loading") {
    return (
      <p className="muted" role="status">
        {t("title")}…
      </p>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="card" role="alert">
        <p>{t("loadFailed")}</p>
        <button type="button" className="button button-secondary" onClick={() => void load()}>
          {provider("gate.retry")}
        </button>
      </div>
    );
  }
  return (
    <StatementBody
      data={state.data}
      months={months.state.kind === "ready" ? months.state.data.statements : []}
      locale={locale}
      businessId={business.businessId}
      timeZone={business.timeZone}
    />
  );
}

/** The rows the desktop table shows before «Ver las N compras». */
const FIRST_ROWS = 7;

/** The Dueño's month, once loaded. */
export function StatementBody({
  data,
  months,
  locale,
  businessId,
  timeZone,
}: {
  data: ProviderStatement;
  /** The issued months, newest first, for «Meses anteriores» and the month picker. */
  months: readonly ProviderStatementMonth[];
  locale: string;
  businessId: string;
  timeZone: string;
}) {
  const t = useTranslations("provider.statement");
  const provider = useTranslations("provider");
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const money = (amount: number) => formatColones(locale, amount);
  const owed = data.totals.totalCrc;
  const monthName = formatMonthName(locale, data.month);
  const status = useIssuedStatus();
  const note = useAdjustmentNote();
  const issued = data.issued ? status(data.issued, owed) : null;
  const { totals } = data;
  const base = `/${locale}/provider/statement`;
  const hrefOf = (month: string) =>
    month === data.month && data.current ? base : `${base}/history?month=${month}`;
  const choices = [
    ...(data.current ? [data.month] : []),
    ...months.map((item) => item.month),
    ...(data.current || months.some((item) => item.month === data.month) ? [] : [data.month]),
  ];

  const owedLabel = data.current
    ? owed < 0
      ? t("guideskPaysSoFar", { month: monthName })
      : t("toPaySoFar", { month: monthName })
    : owed < 0
      ? t("guideskPays", { month: monthName })
      : t("toPay", { month: monthName });

  return (
    <div className="provider-statement">
      {data.current ? null : <BackLink href={base} label={t("title")} />}
      <header className="provider-statement-head">
        <div>
          <h1>{t("title")}</h1>
          <p className="muted provider-statement-sub">{t("subtitle")}</p>
        </div>
        <div className="provider-statement-tools">
          <label className="visually-hidden" htmlFor={`${id}-month`}>
            {t("month")}
          </label>
          <select
            id={`${id}-month`}
            className="provider-month-select"
            value={data.month}
            onChange={(event) => router.push(hrefOf(event.target.value))}
          >
            {choices.map((month) => (
              <option key={month} value={month}>
                {formatMonthTitle(locale, month)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => downloadPurchases(data, locale, timeZone, t("csvHeader"))}
          >
            {t("download")}
          </button>
        </div>
      </header>

      <div className="provider-statement-columns">
        <div className="provider-statement-main">
          <section className="card provider-owed" aria-labelledby={`${id}-owed`}>
            <h2 id={`${id}-owed`} className="provider-owed-label">
              {owedLabel}
            </h2>
            <p className="provider-owed-amount">{money(Math.abs(owed))}</p>
            {data.current ? (
              <p className="provider-owed-note">
                {t(owed < 0 ? "closesOn" : "closesAndPay", {
                  month: formatMonthName(locale, nextMonthOf(data.month)),
                })}
              </p>
            ) : null}
            {data.issued && issued ? (
              <>
                <p>
                  <span className={issued.className}>{issued.label}</span>
                </p>
                <p className="provider-owed-note">
                  {t("invoiceSimulated", { reference: data.issued.invoiceReference })}
                </p>
              </>
            ) : null}
          </section>

          <section aria-labelledby={`${id}-how`}>
            <h2 id={`${id}-how`} className="provider-section-title">
              {t("howTitle")}
            </h2>
            <SumRows
              className="card"
              rows={[
                {
                  label: t("sales", { count: t("purchasesCount", { count: totals.count }) }),
                  value: money(totals.salesCrc),
                },
                {
                  label:
                    totals.commissionBp !== null
                      ? t("commissionAt", { rate: formatPercent(locale, totals.commissionBp) })
                      : t("commission"),
                  value: money(totals.commissionCrc),
                },
                ...(totals.creditsCount > 0
                  ? [
                      {
                        label: t("credits", { count: totals.creditsCount }),
                        value: t("minus", { amount: money(totals.creditsCrc) }),
                      },
                    ]
                  : []),
                ...(totals.reversalsCrc > 0
                  ? [{ label: t("reversals"), value: money(totals.reversalsCrc) }]
                  : []),
              ]}
            />
          </section>

          {data.adjustments.length + data.reversals.length > 0 ? (
            <section aria-labelledby={`${id}-adjustments`}>
              <h2 id={`${id}-adjustments`} className="provider-section-title">
                {t("adjustments")}
              </h2>
              <ul className="card provider-list">
                {data.adjustments.map((line) => (
                  <li key={line.purchaseId} className="provider-list-row">
                    <span className="provider-list-text">
                      <span className="provider-amount">{money(line.totalCrc)}</span>
                      <span className="provider-list-detail">
                        {when(provider, locale, line, timeZone)} · {note(line)}
                      </span>
                    </span>
                    <span className="provider-list-value">{money(line.commissionCrc)}</span>
                  </li>
                ))}
                {/* Spec 033b FR-018: a credit Guidesk gives back. */}
                {data.reversals.map((row) => (
                  <li key={`reversal-${row.redemptionId}`} className="provider-list-row">
                    <span className="provider-list-text">
                      <span className="provider-amount">{t("reversal")}</span>
                      <span className="provider-list-detail">
                        {t("reversalMonth", { month: formatMonth(locale, row.madeMonth) })}
                      </span>
                    </span>
                    <span className="provider-list-value">
                      {provider("points", { count: row.points })}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {data.current && months.length > 0 ? (
            <section aria-labelledby={`${id}-months`}>
              <h2 id={`${id}-months`} className="provider-section-title">
                {t("history")}
              </h2>
              <MonthRows months={months.slice(0, 3)} />
              {months.length > 3 ? (
                <Link className="provider-more" href={`${base}/history`}>
                  {t("allMonths")}
                </Link>
              ) : null}
            </section>
          ) : null}
        </div>

        <section
          className={`provider-statement-purchases${open ? " is-open" : ""}${
            data.purchases.length <= FIRST_ROWS ? " is-short" : ""
          }`}
          aria-labelledby={`${id}-list`}
        >
          <h2 id={`${id}-list`} className="provider-section-title">
            {t("list", { month: monthName })}
          </h2>
          {data.purchases.length === 0 ? (
            <p className="card muted">{t("none")}</p>
          ) : (
            <div className="card provider-statement-table">
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">{t("date")}</th>
                      <th scope="col" className="num">
                        {t("sale")}
                      </th>
                      <th scope="col" className="num">
                        {t("commissionHeader")}
                      </th>
                      <th scope="col">
                        <span className="visually-hidden">{t("photo")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.purchases.map((line, index) => (
                      <tr
                        key={line.purchaseId}
                        className={index >= FIRST_ROWS ? "is-extra" : undefined}
                      >
                        <th scope="row" className="statement-day">
                          {when(provider, locale, line, timeZone)}
                        </th>
                        <td className="num provider-amount">{money(line.totalCrc)}</td>
                        <td className="num">{money(line.commissionCrc)}</td>
                        <td className="provider-statement-photo">
                          {line.hasPhoto ? null : (
                            <span className="badge badge-neutral">{t("noPhoto")}</span>
                          )}
                          {line.hasInvoice ? (
                            <a
                              href={businessPath(
                                businessId,
                                `/purchases/${line.purchaseId}/invoice`,
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {t("invoice")}
                            </a>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {data.purchases.length > 0 ? (
            <button
              type="button"
              className="button-link provider-more"
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? t("showLess") : t("showAll", { count: data.purchases.length })}
            </button>
          ) : null}
        </section>
      </div>
    </div>
  );
}

/** «21 dic, 4:20 p. m.»: when a purchase was made, in the business's zone. */
function when(
  provider: (key: "when.on", values: Record<string, string>) => string,
  locale: string,
  line: ProviderStatementPurchase,
  timeZone: string,
): string {
  return provider("when.on", {
    // «10 dic» never splits; in a narrow column the time may go under it.
    day: formatShortDay(locale, dayOf(line.deviceTime, timeZone)).replace(/ /g, "\u00a0"),
    time: formatTime(locale, line.deviceTime, timeZone),
  });
}

/** «Descargar»: the month's purchases as a CSV file the browser saves; nothing leaves the page. */
function downloadPurchases(
  data: ProviderStatement,
  locale: string,
  timeZone: string,
  header: string,
) {
  const cell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  const rows = data.purchases.map((line) =>
    [
      dayOf(line.deviceTime, timeZone),
      formatTime(locale, line.deviceTime, timeZone),
      line.code,
      line.totalCrc,
      line.commissionCrc,
      line.hasPhoto ? 1 : 0,
    ]
      .map(cell)
      .join(","),
  );
  const file = new Blob([[header, ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `guidesk-${data.month}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/** A closed month's row: its name, what was paid or is owed, its state and a chevron. */
function MonthRows({ months }: { months: readonly ProviderStatementMonth[] }) {
  const t = useTranslations("provider.statement");
  const { locale } = useProvider();
  return (
    <ul className="card provider-list">
      {months.map((item) => {
        const amount = formatColones(locale, Math.abs(item.totalCrc));
        const paid = item.status === "paid" || item.paidMethod === "none" || item.totalCrc === 0;
        const line =
          item.totalCrc === 0
            ? t("statusSettled")
            : item.totalCrc < 0
              ? t(paid ? "monthGuideskPaid" : "monthGuideskPays", { amount })
              : t(paid ? "monthPaid" : "monthDue", { amount });
        const chip = paid
          ? { label: t("chipPaid"), className: "badge badge-success" }
          : item.status === "overdue"
            ? { label: t("chipOverdue"), className: "badge badge-danger" }
            : { label: t("chipPending"), className: "badge badge-waiting" };
        return (
          <li key={item.month} className="provider-list-row booking-row">
            <Link href={`/${locale}/provider/statement/history?month=${item.month}`}>
              <span className="provider-list-text">
                <span className="provider-amount">{formatMonthTitle(locale, item.month)}</span>
                <span className="provider-list-detail">{line}</span>
              </span>
              <span className={chip.className}>{chip.label}</span>
              <Icon data={chevron} size={18} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** «Meses anteriores» (Q7, spec 031): the Dueño's issued statements; a Caja goes back to Validar. */
export function StatementHistory({ month }: { month?: string }) {
  const t = useTranslations("provider.statement");
  const provider = useTranslations("provider");
  const { locale, business } = useProvider();
  const owner = useOwnerOnly();
  const { state, load } = useLoad<ProviderStatementMonths>(
    owner && !month ? businessPath(business.businessId, "/statement/months") : null,
  );

  if (!owner) return null;
  if (month) return <StatementPage month={month} />;
  if (state.kind === "loading") {
    return (
      <p className="muted" role="status">
        {t("history")}…
      </p>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="card" role="alert">
        <p>{t("loadFailed")}</p>
        <button type="button" className="button button-secondary" onClick={() => void load()}>
          {provider("gate.retry")}
        </button>
      </div>
    );
  }
  // The API lists issued statements only, newest first (contracts/money-api.md).
  const past = state.data.statements;
  return (
    <div className="provider-column provider-statement-history">
      <BackLink href={`/${locale}/provider/statement`} label={t("title")} />
      <h1>{t("history")}</h1>
      {past.length === 0 ? (
        <p className="muted">{t("historyNone")}</p>
      ) : (
        <MonthRows months={past} />
      )}
    </div>
  );
}
