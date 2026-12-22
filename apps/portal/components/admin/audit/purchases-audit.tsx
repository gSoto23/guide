"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { AuditCounts } from "@guidesk/contracts";
import { AUDIT_TABS, auditHref, type AuditTab } from "@/lib/admin/audit";
import { PageHeader } from "../../shell/page-header";
import {
  allFilters,
  allPath,
  useAllMonths,
  useAuditBusinesses,
  type AllPurchasesQuery,
} from "./all-filters";
import { AllTab } from "./all-tab";
import { InvoicesTab } from "./invoices-tab";
import { MissingTab } from "./missing-tab";
import { WarningsTab } from "./warnings-tab";

type NavItem = AuditTab | "redemptions";
const NAV: readonly NavItem[] = [...AUDIT_TABS, "redemptions"];
const COUNTED = new Set<NavItem>(["invoices", "warnings", "missing"]);

/** «Todos los comercios» and «Solo sin foto» for «Por revisar» (spec 039, drawing 05). */
function InvoiceFilters({ locale, query }: { locale: string; query: AllPurchasesQuery }) {
  const t = useTranslations("admin.audit");
  const router = useRouter();
  const businessId = useId();
  const businesses = useAuditBusinesses();
  const go = (next: Pick<AllPurchasesQuery, "businessId" | "photo">) =>
    router.push(auditHref(locale, "invoices", next));
  return (
    <>
      <button
        type="button"
        className="button button-secondary button-small filter-end"
        aria-pressed={query.photo === "none"}
        onClick={() =>
          go({
            businessId: query.businessId,
            photo: query.photo === "none" ? undefined : "none",
          })
        }
      >
        {t("invoices.onlyNoPhoto")}
      </button>
      <div className="field">
        <label htmlFor={businessId} className="visually-hidden">
          {t("all.business")}
        </label>
        <select
          id={businessId}
          value={query.businessId ?? ""}
          onChange={(event) =>
            go({ businessId: event.target.value || undefined, photo: query.photo })
          }
        >
          <option value="">{t("all.allBusinesses")}</option>
          {businesses.map((business) => (
            <option key={business.id} value={business.id}>
              {business.name}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}

/**
 * «Exportar» (spec 039 review): the list on screen, every page of it, as a CSV with the same
 * filters; none for warnings, reports or «Canjes».
 */
export function purchasesExportPath(
  tab: AuditTab,
  query: AllPurchasesQuery,
  month: string,
): string | null {
  if (tab === "invoices") {
    return [
      "/api/v1/admin/purchases/export?tab=invoices",
      query.businessId ? `businessId=${query.businessId}` : null,
      query.photo ? `photo=${query.photo}` : null,
    ]
      .filter(Boolean)
      .join("&");
  }
  if (tab === "all" && query.kind !== "redemptions") {
    return allPath("/api/v1/admin/purchases/export?tab=all", query, month);
  }
  return null;
}

/**
 * «Compras» (spec 033, screen A4, FR-008; spec 039 drawing 05): «Por revisar», «Avisos»,
 * «Faltantes», «Todas» and «Canjes» as a segmented control, each its own route, with the counts
 * the last answer carried; «Por revisar» filters by business and by «Sin foto».
 */
export function PurchasesAudit({
  locale,
  tab,
  query,
}: {
  locale: string;
  tab: AuditTab;
  query: AllPurchasesQuery;
}) {
  const t = useTranslations("admin.audit");
  const [counts, setCounts] = useState<AuditCounts | null>(null);
  const current: NavItem = tab === "all" && query.kind === "redemptions" ? "redemptions" : tab;
  // Between «Todas» and «Canjes» the month, business and code stay (spec 033b FR-015).
  const kept = tab === "all" ? allFilters(query) : {};
  const exportPath = purchasesExportPath(tab, query, useAllMonths(query).month);

  return (
    <section aria-labelledby="audit-title">
      <PageHeader
        title={t("title")}
        titleId="audit-title"
        help={t("help")}
        action={
          exportPath ? (
            <a className="button button-secondary" href={exportPath} download>
              {t("export")}
            </a>
          ) : null
        }
      />
      <div className="filter-bar audit-bar">
        <nav aria-label={t("tabs.label")}>
          <div className="segmented audit-tabs">
            {NAV.map((value) => (
              <Link
                key={value}
                href={
                  value === "redemptions"
                    ? auditHref(locale, "all", { ...kept, kind: "redemptions" })
                    : value === "all"
                      ? auditHref(locale, "all", { ...kept, kind: undefined })
                      : auditHref(locale, value)
                }
                className="button"
                aria-current={value === current ? "page" : undefined}
              >
                {t(`tabs.${value}`)}
                {COUNTED.has(value) ? (
                  <>
                    {" "}
                    <span className="segmented-count">
                      {counts ? counts[value as keyof AuditCounts] : "…"}
                    </span>
                  </>
                ) : null}
              </Link>
            ))}
          </div>
        </nav>
        {tab === "invoices" ? <InvoiceFilters locale={locale} query={query} /> : null}
      </div>
      {tab === "warnings" ? <WarningsTab locale={locale} onCounts={setCounts} /> : null}
      {tab === "invoices" ? (
        <InvoicesTab locale={locale} query={query} counts={counts} onCounts={setCounts} />
      ) : null}
      {tab === "missing" ? <MissingTab locale={locale} onCounts={setCounts} /> : null}
      {tab === "all" ? <AllTab locale={locale} query={query} onCounts={setCounts} /> : null}
    </section>
  );
}
