"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type {
  ProviderIssuedStatement,
  ProviderStatement,
  ProviderStatementAdjustment,
  ProviderStatementMonths,
} from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { businessPath } from "@/lib/provider/api";
import { formatColones, formatMonth, formatShortDay } from "@/lib/provider/format";
import { useProvider } from "./provider-context";
import { ReportLink } from "./report-link";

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
 * Estado de cuenta (spec 029 P5, FR-033 to FR-037; spec 031 FR-008), the Dueño's only: the running
 * month, or a closed one (`month`) with its issued statement's state, the month's total to pay, its
 * purchases and invoices, earlier purchases it bills, and how the month is paid. No commission,
 * credit or rate shows on any line (founder decision, 2026-12-10).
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
      locale={locale}
      businessId={business.businessId}
      timeZone={business.timeZone}
      isShop={business.isShop}
    />
  );
}

/** The Dueño's month, once loaded. */
export function StatementBody({
  data,
  locale,
  businessId,
  timeZone,
  isShop,
}: {
  data: ProviderStatement;
  locale: string;
  businessId: string;
  timeZone: string;
  isShop: boolean;
}) {
  const t = useTranslations("provider.statement");
  const provider = useTranslations("provider");
  const purchases = useTranslations("provider.purchases");
  const money = (amount: number) => formatColones(locale, amount);
  const day = (iso: string) => formatShortDay(locale, dayOf(iso, timeZone));
  const invoice = (purchaseId: string) =>
    businessPath(businessId, `/purchases/${purchaseId}/invoice`);
  const owed = data.totals.totalCrc;
  const status = useIssuedStatus();
  const note = useAdjustmentNote();
  const issued = data.issued ? status(data.issued, owed) : null;
  return (
    <div className="provider-statement">
      <header className="provider-purchases-header">
        <h1>{t("title")}</h1>
        <p className="muted">{formatMonth(locale, data.month)}</p>
      </header>

      <section className="card" aria-labelledby="statement-total">
        <p id="statement-total" className="metric-label">
          {owed < 0 ? t("guideskPaysTitle") : data.current ? t("toPaySoFar") : t("toPay")}
        </p>
        <p className="metric-value">{money(Math.abs(owed))}</p>
        {data.current && owed >= 0 ? <p className="muted">{t("charged")}</p> : null}
        <div className="metric-grid">
          <div className="metric">
            <p className="metric-label">{t("purchasesTile")}</p>
            <p className="metric-value">{data.totals.count}</p>
          </div>
          <div className="metric">
            <p className="metric-label">{t("salesTile")}</p>
            <p className="metric-value">{money(data.totals.salesCrc)}</p>
          </div>
        </div>
        {data.issued && issued ? (
          <>
            <p>
              <span className={issued.className}>{issued.label}</span>
            </p>
            <p className="muted">
              {t("invoiceSimulated", { reference: data.issued.invoiceReference })}
            </p>
          </>
        ) : null}
      </section>

      <section className="card" aria-labelledby="statement-list">
        <h2 id="statement-list">{t("list")}</h2>
        {data.purchases.length === 0 ? <p className="muted">{t("none")}</p> : null}
        {data.purchases.length > 0 ? (
          <>
            <div className="table-scroll ledger-table">
              <table className="data-table">
                <caption className="visually-hidden">{t("list")}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t("date")}</th>
                    <th scope="col">{t("code")}</th>
                    <th scope="col">{t("amount")}</th>
                    <th scope="col">{t("invoice")}</th>
                    {data.contactEmail ? <th scope="col">{t("wrongHeader")}</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {data.purchases.map((line) => (
                    <tr key={line.purchaseId}>
                      <th scope="row" className="statement-day">
                        {day(line.deviceTime)}
                      </th>
                      <td className="provider-result-code">{line.code}</td>
                      <td>{money(line.totalCrc)}</td>
                      <td>
                        {line.hasInvoice ? (
                          <a
                            href={invoice(line.purchaseId)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {t("invoice")} ›
                          </a>
                        ) : null}
                      </td>
                      {data.contactEmail ? (
                        <td>
                          <ReportLink
                            code={line.code}
                            deviceTime={line.deviceTime}
                            contactEmail={data.contactEmail}
                            label={t("reportShort")}
                          />
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="ledger-rows">
              {data.purchases.map((line) => (
                <li key={line.purchaseId} className="ledger-row provider-statement-row">
                  <div>
                    <p className="ledger-row-name provider-result-code">{line.code}</p>
                    <p className="muted">
                      {day(line.deviceTime)} · {money(line.totalCrc)}
                    </p>
                    {line.hasInvoice ? (
                      <a href={invoice(line.purchaseId)} target="_blank" rel="noopener noreferrer">
                        {t("invoice")} ›
                      </a>
                    ) : null}
                    {data.contactEmail ? (
                      <ReportLink
                        code={line.code}
                        deviceTime={line.deviceTime}
                        contactEmail={data.contactEmail}
                      />
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {data.purchases.length > 0 && !data.contactEmail ? (
          <p className="muted provider-report">{purchases("reportFallback")}</p>
        ) : null}
      </section>

      {data.adjustments.length + data.reversals.length > 0 ? (
        <section className="card" aria-labelledby="statement-adjustments">
          <h2 id="statement-adjustments">{t("adjustments")}</h2>
          <ul className="provider-rows">
            {data.adjustments.map((line) => (
              <li key={line.purchaseId}>
                <span className="provider-result-code">{line.code}</span>
                <span>
                  {day(line.deviceTime)} · {money(line.totalCrc)}
                </span>
                <span className="muted">{note(line)}</span>
              </li>
            ))}
            {/* Spec 033b FR-018: a credit Guidesk gives back, with no amount like a redemption. */}
            {data.reversals.map((row) => (
              <li key={`reversal-${row.redemptionId}`}>
                <span>{t("reversal")}</span>
                <span>{provider("points", { count: row.points })}</span>
                <span className="muted">
                  {t("reversalMonth", { month: formatMonth(locale, row.madeMonth) })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.redemptions.length > 0 ? (
        <section className="card" aria-labelledby="statement-redemptions">
          <h2 id="statement-redemptions">{t("redemptions")}</h2>
          <ul className="provider-rows">
            {data.redemptions.map((row) => (
              <li key={row.redemptionId}>
                <span>{day(row.createdAt)}</span>
                <span>{provider("points", { count: row.points })}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="card" aria-labelledby="statement-how">
        <h2 id="statement-how">{t("howTitle")}</h2>
        <p>{t("howBody")}</p>
        {isShop ? <p className="muted">{t("shopsNote")}</p> : null}
      </section>

      {data.current ? (
        <Link className="button button-secondary" href={`/${locale}/provider/statement/history`}>
          {t("history")}
        </Link>
      ) : null}
    </div>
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
  const status = useIssuedStatus();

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
    <div className="provider-statement">
      <header className="provider-purchases-header">
        <h1>{t("history")}</h1>
      </header>
      {past.length === 0 ? <p className="muted">{t("historyNone")}</p> : null}
      <ul className="provider-rows card">
        {past.map((item) => (
          <li key={item.month}>
            <Link href={`/${locale}/provider/statement/history?month=${item.month}`}>
              {formatMonth(locale, item.month)}
            </Link>
            <span className="muted">
              {t("monthCard", {
                count: t("purchasesCount", { count: item.purchasesCount }),
                amount: formatColones(locale, Math.abs(item.totalCrc)),
              })}
            </span>
            <span className={status(item, item.totalCrc).className}>
              {status(item, item.totalCrc).label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
