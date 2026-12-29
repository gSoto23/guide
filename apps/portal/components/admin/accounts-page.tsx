"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon, sliders } from "@guidesk/ui";
import type { AccountList, AccountListItem, AccountsQuery } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { ACCOUNT_FILTERS, accountStatusClass, planMixLine } from "@/lib/admin/accounts";
import { focusSoon } from "@/lib/admin/focus";
import { share } from "@/lib/plan";
import { Modal } from "../modal";
import { PageHeader } from "../shell/page-header";
import { useAdminAccessCheck } from "./admin-actions";
import { AccountPanel } from "./account-panel";
import { AccountTools } from "./account-tools";
import { AdminFilters } from "./admin-filters";
import { BillingStartForm } from "./billing-start";

type StatusFilter = AccountsQuery["status"];

/**
 * «Cuentas» (spec 027 US6, screen A7; spec 039 drawing 08): how many accounts and houses, chips for
 * «Tarjeta falló» and «Al tope» with their counts, search by account name or member email, pages
 * of 25 with Cuenta, Casas y plan, Respuestas del mes and Estado (a table from 1024 px, stacked rows
 * below), one account's panel beside the table, and «Cobros y límites» in a dialog. Resumen links
 * here with `status` or `account`, and the Admin guide view's back link adds `house` (spec 047).
 */
export function AccountsPage({
  locale,
  initialStatus,
  initialAccount,
  initialHouse,
}: {
  locale: string;
  initialStatus?: StatusFilter;
  initialAccount?: string;
  /** A house of `initialAccount` whose sheet the panel opens on. */
  initialHouse?: string;
}) {
  const t = useTranslations("admin.accounts");
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [only, setOnly] = useState<StatusFilter>(initialStatus);
  const [list, setList] = useState<AccountList | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(initialAccount ?? null);
  /** The first panel's house, once: closing or changing the account drops it. */
  const [firstHouse, setFirstHouse] = useState(initialHouse);
  const [tools, setTools] = useState(false);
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
  }, [page, search, only, checkAccess]);

  useEffect(() => {
    void load();
    return () => pending.current?.abort();
  }, [load]);

  const pages = list ? Math.max(1, Math.ceil(list.totals.accounts / list.pageSize)) : 1;
  const mix = (item: AccountListItem) =>
    planMixLine(item.mix, (plan) => t(`plans.${plan}`)) || t("noActiveHouses");
  const houses = (item: AccountListItem) => t("houses", { count: item.properties });
  const replies = (item: AccountListItem) =>
    t("repliesValue", {
      used: number.format(item.replies.used),
      limit: number.format(item.replies.limit),
    });
  const bar = (item: AccountListItem) => {
    const used = share(item.replies.used, item.replies.limit);
    return (
      <span
        className={used >= 80 ? "bar-track account-bar is-high" : "bar-track account-bar"}
        aria-hidden="true"
      >
        <span className="bar-fill" style={{ width: `${used}%` }} />
      </span>
    );
  };
  const status = (item: AccountListItem) => (
    <span className={accountStatusClass(item.status)}>{t(`statuses.${item.status}`)}</span>
  );
  const open = (item: AccountListItem) => (
    <button
      type="button"
      className="account-open"
      aria-current={selected === item.workspaceId ? "true" : undefined}
      data-focus={`account-open-${item.workspaceId}`}
      onClick={() => setSelected(item.workspaceId)}
    >
      {item.name}
    </button>
  );
  const counts = list?.counts;
  const countOf = (value: StatusFilter) =>
    !counts
      ? null
      : value === "card_failed"
        ? counts.cardFailed
        : value === "at_cap"
          ? counts.atCap
          : counts.all;

  return (
    <section aria-labelledby="accounts-title">
      <PageHeader
        title={t("title")}
        titleId="accounts-title"
        help={
          list
            ? t("totals", {
                accounts: list.totals.accounts,
                properties: list.totals.properties,
                accountsText: number.format(list.totals.accounts),
                propertiesText: number.format(list.totals.properties),
              })
            : undefined
        }
        action={
          <button
            type="button"
            className="button button-secondary"
            data-focus="accounts-tools"
            onClick={() => setTools(true)}
          >
            <Icon data={sliders} size={18} />
            {t("tools.open")}
          </button>
        }
      />
      <AdminFilters>
        <div className="segmented" role="group" aria-label={t("filterLabel")}>
          {ACCOUNT_FILTERS.map((value) => (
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
              {countOf(value) === null ? null : (
                <>
                  {" "}
                  <span className="segmented-count">{countOf(value)}</span>
                </>
              )}
            </button>
          ))}
        </div>
        <div className="field list-search filter-end" role="search">
          <label htmlFor={searchId} className="visually-hidden">
            {t("search")}
          </label>
          <input
            id={searchId}
            type="search"
            autoComplete="off"
            maxLength={100}
            placeholder={t("search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </AdminFilters>
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!list && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      <div className={selected ? "accounts-layout has-panel" : "accounts-layout"}>
        <div className="accounts-list">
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
                <table className="data-table accounts-table">
                  <caption className="visually-hidden">{t("title")}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t("columns.account")}</th>
                      <th scope="col">{t("columns.properties")}</th>
                      <th scope="col">{t("columns.replies")}</th>
                      <th scope="col">{t("columns.status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.items.map((item) => (
                      <tr
                        key={item.workspaceId}
                        className={selected === item.workspaceId ? "is-selected" : undefined}
                      >
                        <th scope="row" className="account-cell">
                          {open(item)}
                          <span
                            className="muted truncate-name"
                            title={item.ownerEmail ?? undefined}
                          >
                            {item.ownerEmail ?? t("noOwner")}
                          </span>
                        </th>
                        <td className="account-cell">
                          {houses(item)}
                          <span className="muted">{mix(item)}</span>
                        </td>
                        <td>
                          <span className="account-replies">
                            {bar(item)}
                            {replies(item)}
                          </span>
                        </td>
                        <td className="account-status">{status(item)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="ledger-rows">
                {list.items.map((item) => (
                  <li key={item.workspaceId} className="ledger-row account-row">
                    <div>
                      <p className="ledger-row-name">{open(item)}</p>
                      <p className="muted truncate-name" title={item.ownerEmail ?? undefined}>
                        {item.ownerEmail ?? t("noOwner")}
                      </p>
                      <p>{t("rowSummary", { houses: houses(item), plan: mix(item) })}</p>
                      <p className="account-replies">
                        {bar(item)}
                        {t("repliesLine", { replies: replies(item) })}
                      </p>
                    </div>
                    {status(item)}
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
        </div>
        {selected ? (
          <AccountPanel
            key={selected}
            workspaceId={selected}
            initialHouse={selected === initialAccount ? firstHouse : undefined}
            locale={locale}
            onChanged={() => void load()}
            onClose={() => {
              focusSoon(`account-open-${selected}`);
              setFirstHouse(undefined);
              setSelected(null);
            }}
          />
        ) : null}
      </div>
      {tools ? (
        <Modal
          titleId="accounts-tools-title"
          className="accounts-tools"
          onClose={() => {
            setTools(false);
            focusSoon("accounts-tools");
          }}
        >
          <div className="account-panel-head">
            <h2 id="accounts-tools-title" tabIndex={-1}>
              {t("tools.open")}
            </h2>
            <button
              type="button"
              className="button button-quiet"
              onClick={() => {
                setTools(false);
                focusSoon("accounts-tools");
              }}
            >
              {t("close")}
            </button>
          </div>
          <BillingStartForm locale={locale} />
          <AccountTools />
        </Modal>
      ) : null}
    </section>
  );
}
