"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { AuditCounts, AuditPurchaseRow, BusinessList, CodeLookup } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { auditHref, formatMoment } from "@/lib/admin/audit";
import { closedMonths, costaRicaToday } from "@/lib/money";
import { problemOf } from "@/lib/properties-api";
import { formatColones, formatMonth } from "@/lib/provider/format";
import { DemoBadge } from "../demo";
import { PurchaseFlags } from "./invoices-tab";
import { InvoiceReviewPanel } from "./invoice-review-panel";
import { useAuditPage } from "./use-audit-page";

export interface AllPurchasesQuery {
  id?: string;
  month?: string;
  businessId?: string;
  codeId?: string;
}

/**
 * «Todas las compras» (spec 033 US5; FR-027, FR-028): purchases newest first by the phone's time,
 * by month, business or code; a code spans every month and shows in full, since staff asked for
 * it (FR-032). A typed code is looked up by POST, never put in an address.
 */
export function AllTab({
  locale,
  query,
  includeDemo,
  onCounts,
}: {
  locale: string;
  query: AllPurchasesQuery;
  includeDemo: boolean;
  onCounts: (counts: AuditCounts) => void;
}) {
  const t = useTranslations("admin.audit");
  const router = useRouter();
  const monthId = useId();
  const businessId = useId();
  const codeId = useId();
  const today = costaRicaToday();
  const months = [today.slice(0, 7), ...closedMonths(today, 12)];
  const month = query.month ?? months[0]!;
  const [businesses, setBusinesses] = useState<BusinessList["items"]>([]);
  const [typed, setTyped] = useState("");
  const [codeMessage, setCodeMessage] = useState<string | null>(null);
  const filters = {
    month: query.codeId ? undefined : query.month,
    businessId: query.businessId,
    codeId: query.codeId,
  };
  const path = query.codeId
    ? `/api/v1/admin/purchases?tab=all&codeId=${query.codeId}${query.businessId ? `&businessId=${query.businessId}` : ""}`
    : `/api/v1/admin/purchases?tab=all&month=${month}${query.businessId ? `&businessId=${query.businessId}` : ""}`;
  const { data, items, failed, reload, more } = useAuditPage<AuditPurchaseRow>(
    path,
    includeDemo,
    onCounts,
  );
  const money = (amount: number) => formatColones(locale, amount);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<BusinessList>("/api/v1/admin/businesses?status=all", { signal: controller.signal })
      .then((list) => setBusinesses(list.items))
      .catch(() => setBusinesses([]));
    return () => controller.abort();
  }, []);

  const go = (next: AllPurchasesQuery) => router.push(auditHref(locale, "all", { ...next }));

  async function findCode(event: FormEvent) {
    event.preventDefault();
    setCodeMessage(null);
    try {
      const found = await apiFetch<CodeLookup>("/api/v1/admin/codes/lookup", {
        method: "POST",
        body: { code: typed },
      });
      go({ codeId: found.codeId, businessId: query.businessId });
    } catch (caught) {
      setCodeMessage(
        problemOf(caught)?.code === "not_found" ? t("all.codeNotFound") : t("loadFailed"),
      );
    }
  }

  return (
    <div className="audit-master" data-view={query.id ? "detail" : "list"}>
      <section className="audit-master-list" aria-labelledby="audit-all">
        <h2 id="audit-all">
          {query.codeId && items[0]
            ? t("all.forCode", { code: items[0].code.masked })
            : t("all.title")}
        </h2>
        <div className="audit-filters">
          {query.codeId ? (
            <button
              type="button"
              className="button button-secondary"
              onClick={() => go({ businessId: query.businessId })}
            >
              {t("all.clearCode")}
            </button>
          ) : (
            <div className="field">
              <label htmlFor={monthId}>{t("all.month")}</label>
              <select
                id={monthId}
                value={month}
                onChange={(event) => go({ ...filters, month: event.target.value })}
              >
                {months.map((option) => (
                  <option key={option} value={option}>
                    {formatMonth(locale, option)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="field">
            <label htmlFor={businessId}>{t("all.business")}</label>
            <select
              id={businessId}
              value={query.businessId ?? ""}
              onChange={(event) => go({ ...filters, businessId: event.target.value || undefined })}
            >
              <option value="">{t("all.allBusinesses")}</option>
              {businesses.map((business) => (
                <option key={business.id} value={business.id}>
                  {business.name}
                </option>
              ))}
            </select>
          </div>
          <form className="field" onSubmit={(event) => void findCode(event)} noValidate>
            <label htmlFor={codeId}>{t("all.code")}</label>
            <div className="audit-code-search">
              <input
                id={codeId}
                type="text"
                autoComplete="off"
                spellCheck={false}
                maxLength={40}
                aria-describedby={`${codeId}-help`}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
              />
              <button
                type="submit"
                className="button button-secondary"
                disabled={typed.trim() === ""}
              >
                {t("all.find")}
              </button>
            </div>
            <p id={`${codeId}-help`} className="muted">
              {t("all.codeHelp")}
            </p>
            {codeMessage ? (
              <p className="alert alert-error" role="alert">
                {codeMessage}
              </p>
            ) : null}
          </form>
        </div>
        {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
        {!data && !failed ? (
          <p className="muted" role="status">
            {t("loading")}
          </p>
        ) : null}
        {data && items.length === 0 ? <p className="muted">{t("all.empty")}</p> : null}
        <ul className="business-list">
          {items.map((row) => (
            <li key={row.id}>
              <Link
                href={auditHref(locale, "all", { ...filters, id: row.id })}
                aria-current={row.id === query.id ? "page" : undefined}
                className="business-row"
              >
                <span className="business-row-name">
                  {row.business.name} {row.business.demo ? <DemoBadge /> : null}
                </span>
                <span className="muted">
                  {formatMoment(locale, row.deviceTime)} · {money(row.totalCrc)} ·{" "}
                  {t("all.commission")} {money(row.commissionCrc)} · {row.code.masked}
                </span>
                <span className="business-row-pills">
                  <span className={row.state === "registered" ? "badge" : "badge badge-waiting"}>
                    {t(`states.${row.state}`)}
                  </span>
                </span>
                <PurchaseFlags row={row} withPending />
              </Link>
            </li>
          ))}
        </ul>
        {more ? (
          <button type="button" className="button button-secondary" onClick={() => void more()}>
            {t("loadMore")}
          </button>
        ) : null}
      </section>
      <div className="audit-master-detail">
        {query.id ? (
          <InvoiceReviewPanel
            locale={locale}
            purchaseId={query.id}
            backHref={auditHref(locale, "all", filters)}
            onChanged={() => void reload()}
          />
        ) : (
          <p className="muted audit-master-empty">{t("panel.select")}</p>
        )}
      </div>
    </div>
  );
}
