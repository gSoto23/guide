"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { AuditCounts, BusinessList, CodeLookup } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { auditHref } from "@/lib/admin/audit";
import { withDemo } from "@/lib/admin/demo";
import { closedMonths, costaRicaToday } from "@/lib/money";
import { problemOf } from "@/lib/properties-api";
import { formatMonth } from "@/lib/provider/format";

export interface AllPurchasesQuery {
  id?: string;
  month?: string;
  businessId?: string;
  codeId?: string;
  /** Spec 033b (FR-015): `redemptions` lists «Canjes» instead of purchases. */
  kind?: string;
}

export interface AllTabProps {
  locale: string;
  query: AllPurchasesQuery;
  includeDemo: boolean;
  onCounts: (counts: AuditCounts) => void;
}

/** The month the lists read: the chosen one, or this month in Costa Rica. */
export function useAllMonths(query: AllPurchasesQuery) {
  const today = costaRicaToday();
  const months = [today.slice(0, 7), ...closedMonths(today, 12)];
  return { months, month: query.month ?? months[0]! };
}

/** The filters the address keeps, with a code replacing the month. */
export function allFilters(query: AllPurchasesQuery) {
  return {
    month: query.codeId ? undefined : query.month,
    businessId: query.businessId,
    codeId: query.codeId,
    kind: query.kind === "redemptions" ? "redemptions" : undefined,
  };
}

/** The list's address: by code across every month, or by month; with the business when chosen. */
export function allPath(base: string, query: AllPurchasesQuery, month: string): string {
  const business = query.businessId ? `&businessId=${query.businessId}` : "";
  const separator = base.includes("?") ? "&" : "?";
  return query.codeId
    ? `${base}${separator}codeId=${query.codeId}${business}`
    : `${base}${separator}month=${month}${business}`;
}

/**
 * The switch and the filters both lists share (FR-027, FR-028; spec 033b FR-015): month, business
 * and a typed code, which is looked up by POST and kept as its id.
 */
export function AllFilters({
  locale,
  query,
  includeDemo,
}: {
  locale: string;
  query: AllPurchasesQuery;
  includeDemo: boolean;
}) {
  const t = useTranslations("admin.audit");
  const router = useRouter();
  const monthId = useId();
  const businessId = useId();
  const codeId = useId();
  const { months, month } = useAllMonths(query);
  const [businesses, setBusinesses] = useState<BusinessList["items"]>([]);
  const [typed, setTyped] = useState("");
  const [codeMessage, setCodeMessage] = useState<string | null>(null);
  const filters = allFilters(query);
  const redemptions = filters.kind === "redemptions";

  useEffect(() => {
    const controller = new AbortController();
    // Spec 035 FR-012: the «Comercio» choices follow «Incluir demo» like the list.
    apiFetch<BusinessList>(withDemo("/api/v1/admin/businesses?status=all", includeDemo), {
      signal: controller.signal,
    })
      .then((list) => setBusinesses(list.items))
      .catch(() => setBusinesses([]));
    return () => controller.abort();
  }, [includeDemo]);

  const go = (next: AllPurchasesQuery) =>
    router.push(auditHref(locale, "all", { ...next, kind: filters.kind }));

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
    <>
      <nav aria-label={t("redemptions.switch")}>
        <div className="segmented audit-kinds">
          <Link
            href={auditHref(locale, "all", { ...filters, kind: undefined })}
            className="button"
            aria-current={redemptions ? undefined : "page"}
          >
            {t("redemptions.purchases")}
          </Link>
          <Link
            href={auditHref(locale, "all", { ...filters, kind: "redemptions" })}
            className="button"
            aria-current={redemptions ? "page" : undefined}
          >
            {t("redemptions.redemptions")}
          </Link>
        </div>
      </nav>
      <div className="filter-bar">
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
          {/* The hint sits on the label's line, so the three boxes line up (staging V2a note 3). */}
          <div className="audit-code-label">
            <label htmlFor={codeId}>{t("all.code")}</label>
            <span id={`${codeId}-help`} className="muted">
              {t("all.codeHelp")}
            </span>
          </div>
          <div className="audit-code-search">
            <input
              id={codeId}
              type="text"
              autoComplete="off"
              spellCheck={false}
              maxLength={40}
              aria-describedby={codeMessage ? `${codeId}-help ${codeId}-error` : `${codeId}-help`}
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
        </form>
      </div>
      {codeMessage ? (
        <p id={`${codeId}-error`} className="alert alert-error" role="alert">
          {codeMessage}
        </p>
      ) : null}
    </>
  );
}
