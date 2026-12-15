"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { AuditCounts } from "@guidesk/contracts";
import { AUDIT_TABS, auditHref, type AuditTab } from "@/lib/admin/audit";
import { PageHeader } from "../../shell/page-header";
import { AdminFilters } from "../demo";
import { type AllPurchasesQuery } from "./all-filters";
import { AllTab } from "./all-tab";
import { InvoicesTab } from "./invoices-tab";
import { MissingTab } from "./missing-tab";
import { WarningsTab } from "./warnings-tab";

/**
 * «Compras y auditoría» (spec 033, screen A4; FR-008): four tabs as a segmented control, each its
 * own route, with the counts the last answer carried.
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
  const [includeDemo, setIncludeDemo] = useState(false);
  const [counts, setCounts] = useState<AuditCounts | null>(null);
  const count = (key: "warnings" | "invoices" | "missing") => (counts ? counts[key] : "…");

  return (
    <section aria-labelledby="audit-title">
      <PageHeader title={t("title")} titleId="audit-title" />
      <nav aria-label={t("tabs.label")}>
        <div className="segmented audit-tabs">
          {AUDIT_TABS.map((value) => (
            <Link
              key={value}
              href={auditHref(locale, value)}
              className="button"
              aria-current={value === tab ? "page" : undefined}
            >
              {value === "all" ? t("tabs.all") : t(`tabs.${value}`, { count: count(value) })}
            </Link>
          ))}
        </div>
      </nav>
      <AdminFilters includeDemo={includeDemo} onIncludeDemo={setIncludeDemo} />
      {tab === "warnings" ? (
        <WarningsTab locale={locale} includeDemo={includeDemo} onCounts={setCounts} />
      ) : null}
      {tab === "invoices" ? (
        <InvoicesTab
          locale={locale}
          selected={query.id}
          includeDemo={includeDemo}
          onCounts={setCounts}
        />
      ) : null}
      {tab === "missing" ? (
        <MissingTab locale={locale} includeDemo={includeDemo} onCounts={setCounts} />
      ) : null}
      {tab === "all" ? (
        <AllTab locale={locale} query={query} includeDemo={includeDemo} onCounts={setCounts} />
      ) : null}
    </section>
  );
}
