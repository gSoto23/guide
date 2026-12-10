"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { ProviderStatement, ProviderStatementMonths } from "@guidesk/contracts";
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
 * Estado de cuenta (spec 029 P5, FR-033 to FR-037): the running month for both roles, or a past
 * month for the Dueño (`month`), with the commission of each purchase, the shop's credits, the
 * invoices and how the month is paid. Figures are computed until spec 031 issues statements.
 */
export function StatementPage({ month }: { month?: string }) {
  const t = useTranslations("provider.statement");
  const provider = useTranslations("provider");
  const purchases = useTranslations("provider.purchases");
  const { locale, business } = useProvider();
  const query = month ? `?month=${month}` : "";
  const { state, load } = useLoad<ProviderStatement>(
    businessPath(business.businessId, `/statement${query}`),
  );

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
  const { data } = state;
  const money = (amount: number) => formatColones(locale, amount);
  const day = (iso: string) => formatShortDay(locale, dayOf(iso, business.timeZone));
  const owner = business.role === "owner";
  const invoice = (purchaseId: string) =>
    businessPath(business.businessId, `/purchases/${purchaseId}/invoice`);
  return (
    <div className="provider-statement">
      <header className="provider-purchases-header">
        <h1>{t("title")}</h1>
        <p className="muted">{formatMonth(locale, data.month)}</p>
      </header>

      <section className="card" aria-labelledby="statement-total">
        <p className="metric-label">{data.current ? t("monthCommission") : t("commission")}</p>
        <p className="metric-value">{money(data.totals.commissionCrc)}</p>
        {data.current ? <p className="muted">{t("charged")}</p> : null}
        <div className="metric-grid">
          <div className="metric">
            <p className="metric-label">{t("purchasesTile")}</p>
            <p className="metric-value">{data.totals.count}</p>
          </div>
          <div className="metric">
            <p className="metric-label">{t("salesTile")}</p>
            <p className="metric-value">{money(data.totals.salesCrc)}</p>
          </div>
          {business.isShop || data.totals.creditsCrc > 0 ? (
            <div className="metric">
              <p className="metric-label">{t("creditsTile")}</p>
              <p className="metric-value">{money(data.totals.creditsCrc)}</p>
            </div>
          ) : null}
        </div>
        <p className="provider-totals">
          <span id="statement-total">
            {t("total")} {money(data.totals.totalCrc)}
          </span>
          {data.totals.totalCrc < 0 ? (
            <span>{t("guideskPays", { amount: money(-data.totals.totalCrc) })}</span>
          ) : null}
        </p>
        <p className="muted">{t("computed")}</p>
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
                    <th scope="col">{t("commission")}</th>
                    <th scope="col">{t("invoice")}</th>
                    {data.contactEmail ? <th scope="col">{t("wrongHeader")}</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {data.purchases.map((line) => (
                    <tr key={line.purchaseId}>
                      <th scope="row">{day(line.deviceTime)}</th>
                      <td className="provider-result-code">{line.code}</td>
                      <td>{money(line.totalCrc)}</td>
                      <td>{money(line.commissionCrc)}</td>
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
                  <p>
                    <span className="visually-hidden">{t("commission")} </span>
                    {money(line.commissionCrc)}
                  </p>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {data.purchases.length > 0 && !data.contactEmail ? (
          <p className="muted provider-report">{purchases("reportFallback")}</p>
        ) : null}
      </section>

      {data.redemptions.length > 0 ? (
        <section className="card" aria-labelledby="statement-redemptions">
          <h2 id="statement-redemptions">{t("redemptions")}</h2>
          <ul className="provider-rows">
            {data.redemptions.map((row) => (
              <li key={row.redemptionId}>
                <span>{day(row.createdAt)}</span>
                <span>
                  {t("redemptionRow", {
                    points: provider("points", { count: row.points }),
                    amount: money(row.costCrc),
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="card" aria-labelledby="statement-how">
        <h2 id="statement-how">{t("howTitle")}</h2>
        <p>{t("howBody")}</p>
        {business.isShop ? <p className="muted">{t("shopsNote")}</p> : null}
      </section>

      {owner && data.current ? (
        <Link className="button button-secondary" href={`/${locale}/provider/statement/history`}>
          {t("history")}
        </Link>
      ) : null}
    </div>
  );
}

/** «Meses anteriores» (Q7): the Dueño's months with activity; a Caja is sent back to the month. */
export function StatementHistory({ month }: { month?: string }) {
  const t = useTranslations("provider.statement");
  const provider = useTranslations("provider");
  const router = useRouter();
  const { locale, business } = useProvider();
  const owner = business.role === "owner";
  const { state, load } = useLoad<ProviderStatementMonths>(
    owner && !month ? businessPath(business.businessId, "/statement/months") : null,
  );

  useEffect(() => {
    if (!owner) router.replace(`/${locale}/provider/statement`);
  }, [locale, owner, router]);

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
  const current = new Intl.DateTimeFormat("en-CA", { timeZone: business.timeZone })
    .format(new Date())
    .slice(0, 7);
  const past = state.data.months.filter((item) => item.month < current);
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
                count: t("purchasesCount", { count: item.count }),
                commission: formatColones(locale, item.commissionCrc),
              })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
