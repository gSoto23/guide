"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { AccountList, AccountListItem, AccountsQuery } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { accountStatusClass } from "@/lib/admin/accounts";
import { focusSoon } from "@/lib/admin/focus";
import { mixParts } from "@/lib/plan";
import { PageHeader } from "../shell/page-header";
import { useAdminAccessCheck } from "./admin-actions";
import { AccountPanel } from "./account-panel";
import { AccountTools } from "./account-tools";
import { AdminFilters } from "./demo";

/** What needs the team's attention: an unpaid card (spec 034b US5), no replies left (V1 FD 39). */
const STATUS_FILTERS = [undefined, "card_failed", "at_cap"] as const;

/**
 * «Cuentas y planes» (spec 027 US6, screen A7): totals, search by account name or member email, the
 * accounts at «Tarjeta falló» or «Llegó al tope», pages of 25 with Cuenta, Casas, Plan, Respuestas
 * del mes and Estado (a table from 1024 px, stacked rows below), one account's panel, and «Límites
 * y herramientas».
 */
export function AccountsPage({ locale }: { locale: string }) {
  const t = useTranslations("admin.accounts");
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [includeDemo, setIncludeDemo] = useState(false);
  const [only, setOnly] = useState<AccountsQuery["status"]>();
  const [list, setList] = useState<AccountList | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const checkAccess = useAdminAccessCheck();
  const pending = useRef<AbortController | null>(null);
  const number = new Intl.NumberFormat(locale);

  // The search runs a moment after typing stops.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    // A slower answer for an earlier search or page never replaces the newer one.
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (search) params.set("q", search);
      if (includeDemo) params.set("includeDemo", "true");
      if (only) params.set("status", only);
      const next = await apiFetch<AccountList>(`/api/v1/admin/accounts?${params.toString()}`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setList(next);
      setFailed(false);
    } catch (caught) {
      if (controller.signal.aborted) return;
      setFailed(true);
      await checkAccess(caught);
    }
  }, [page, search, includeDemo, only, checkAccess]);

  useEffect(() => {
    void load();
    return () => pending.current?.abort();
  }, [load]);

  const pages = list ? Math.max(1, Math.ceil(list.totals.accounts / list.pageSize)) : 1;
  /** Spec 034a FR-019: the plan mix, «2 Pro · 1 Free», or a dash with no active house. */
  const mix = (item: AccountListItem) =>
    mixParts(item.mix)
      .map(({ plan, count }) => `${count} ${t(`plans.${plan}`)}`)
      .join(" · ") || "—";
  const replies = (item: AccountListItem) =>
    t("repliesValue", {
      used: number.format(item.replies.used),
      limit: number.format(item.replies.limit),
    });
  const status = (item: AccountListItem) => (
    <span className={accountStatusClass(item.status)}>{t(`statuses.${item.status}`)}</span>
  );
  const open = (item: AccountListItem) => (
    <button
      type="button"
      className="button button-quiet"
      aria-current={selected === item.workspaceId ? "true" : undefined}
      data-focus={`account-open-${item.workspaceId}`}
      onClick={() => setSelected(item.workspaceId)}
    >
      {t("open")}
      <span className="visually-hidden"> {item.name}</span>
    </button>
  );

  return (
    <section aria-labelledby="accounts-title">
      <PageHeader title={t("title")} titleId="accounts-title" help={t("help")} />
      {list ? (
        <p className="muted">
          {t("totals", {
            accounts: list.totals.accounts,
            properties: list.totals.properties,
            accountsText: number.format(list.totals.accounts),
            propertiesText: number.format(list.totals.properties),
          })}
        </p>
      ) : null}
      <AdminFilters
        includeDemo={includeDemo}
        onIncludeDemo={(checked) => {
          setIncludeDemo(checked);
          setPage(1);
        }}
      >
        <div className="field" role="search">
          <label htmlFor={searchId}>{t("search")}</label>
          <input
            id={searchId}
            type="search"
            autoComplete="off"
            maxLength={100}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="segmented" role="group" aria-label={t("columns.status")}>
          {STATUS_FILTERS.map((value) => (
            <button
              key={value ?? "all"}
              type="button"
              className="button"
              aria-pressed={only === value}
              onClick={() => {
                setOnly(value);
                setPage(1);
              }}
            >
              {value ? t(`statuses.${value}`) : t("allStatuses")}
            </button>
          ))}
        </div>
      </AdminFilters>
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!list && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {list && list.items.length === 0 ? (
        <p className="muted">
          {search
            ? t("emptySearch", { query: search })
            : only
              ? t(`emptyFilter.${only}`)
              : t("empty")}
        </p>
      ) : null}
      {list && list.items.length > 0 ? (
        <>
          <div className="table-scroll ledger-table">
            <table className="data-table">
              <caption className="visually-hidden">{t("title")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("columns.account")}</th>
                  <th scope="col" className="num">
                    {t("columns.properties")}
                  </th>
                  <th scope="col">{t("columns.plan")}</th>
                  <th scope="col" className="num">
                    {t("columns.replies")}
                  </th>
                  <th scope="col">{t("columns.status")}</th>
                  <th scope="col" className="row-actions">
                    <span className="visually-hidden">{t("columns.actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((item) => (
                  <tr key={item.workspaceId}>
                    <th scope="row" className="account-cell">
                      {item.name}
                      <span className="muted">{item.ownerEmail ?? t("noOwner")}</span>
                    </th>
                    <td className="num">{number.format(item.properties)}</td>
                    <td>{mix(item)}</td>
                    <td className="num">{replies(item)}</td>
                    <td className="account-status">{status(item)}</td>
                    <td className="row-actions">{open(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="ledger-rows">
            {list.items.map((item) => (
              <li key={item.workspaceId} className="ledger-row account-row">
                <div>
                  <p className="ledger-row-name">{item.name}</p>
                  <p className="muted">{item.ownerEmail ?? t("noOwner")}</p>
                  <p>
                    {t("rowSummary", {
                      properties: item.properties,
                      plan: mix(item),
                      replies: replies(item),
                    })}
                  </p>
                  {status(item)}
                </div>
                {open(item)}
              </li>
            ))}
          </ul>
          {pages > 1 ? (
            <nav className="actions" aria-label={t("pagination")}>
              <button
                type="button"
                className="button button-secondary"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                {t("previous")}
              </button>
              <span>{t("pageOf", { page, pages })}</span>
              <button
                type="button"
                className="button button-secondary"
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
              >
                {t("next")}
              </button>
            </nav>
          ) : null}
        </>
      ) : null}
      {selected ? (
        <AccountPanel
          key={selected}
          workspaceId={selected}
          locale={locale}
          onChanged={() => void load()}
          onClose={() => {
            focusSoon(`account-open-${selected}`);
            setSelected(null);
          }}
        />
      ) : null}
      <AccountTools />
    </section>
  );
}
