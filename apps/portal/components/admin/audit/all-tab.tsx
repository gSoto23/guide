"use client";

import { useTranslations } from "next-intl";
import type { AuditPurchaseRow } from "@guidesk/contracts";
import { auditHref, formatMoment } from "@/lib/admin/audit";
import { formatColones } from "@/lib/provider/format";
import { AllFilters, allFilters, allPath, useAllMonths, type AllTabProps } from "./all-filters";
import { PurchaseFlags, PurchaseRow } from "./invoices-tab";
import { InvoiceReviewPanel } from "./invoice-review-panel";
import { RedemptionsAll } from "./redemptions";
import { useAuditPage } from "./use-audit-page";

/**
 * «Todas las compras» (spec 033 US5; FR-027, FR-028): purchases newest first by the phone's time,
 * by month, business or code; a code spans every month and shows in full, since staff asked for
 * it (FR-032). A typed code is looked up by POST, never put in an address. Spec 033b (FR-015) and
 * spec 039: the «Canjes» tab lists redemptions with the same filters.
 */
export function AllTab(props: AllTabProps) {
  return props.query.kind === "redemptions" ? (
    <RedemptionsAll {...props} />
  ) : (
    <PurchasesAll {...props} />
  );
}

/** The purchases of «Todas las compras», with a purchase's panel beside them. */
function PurchasesAll({ locale, query, onCounts }: AllTabProps) {
  const t = useTranslations("admin.audit");
  const { month } = useAllMonths(query);
  const filters = allFilters(query);
  const { data, items, failed, reload, more } = useAuditPage<AuditPurchaseRow>(
    allPath("/api/v1/admin/purchases?tab=all", query, month),
    onCounts,
  );
  return (
    <>
      {/* Spec 035 R4: the filters above the split; a phone shows them with the list only. */}
      <div className={query.id ? "list-detail-wide-only" : undefined}>
        <AllFilters locale={locale} query={query} />
      </div>
      <div className="list-detail" data-view={query.id ? "detail" : "list"}>
        <section className="list-detail-list purchase-list-card" aria-labelledby="audit-all">
          <h2 id="audit-all" className="purchase-list-title">
            {query.codeId && items[0]
              ? t("all.forCode", { code: items[0].code.masked })
              : t("all.title")}
          </h2>
          {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
          {!data && !failed ? (
            <p className="muted" role="status">
              {t("loading")}
            </p>
          ) : null}
          {data && items.length === 0 ? <p className="muted">{t("all.empty")}</p> : null}
          <ul className="purchase-list">
            {items.map((row) => (
              <li key={row.id}>
                <PurchaseRow
                  href={auditHref(locale, "all", { ...filters, id: row.id })}
                  current={row.id === query.id}
                  name={row.business.name}
                  amount={formatColones(locale, row.totalCrc)}
                  when={`${formatMoment(locale, row.deviceTime)} · ${row.code.masked}`}
                >
                  {row.state === "registered" ? null : (
                    <span className="badge badge-waiting">{t(`states.${row.state}`)}</span>
                  )}
                  <PurchaseFlags row={row} withPending />
                </PurchaseRow>
              </li>
            ))}
          </ul>
          {more ? (
            <button type="button" className="button button-secondary" onClick={() => void more()}>
              {t("loadMore")}
            </button>
          ) : null}
        </section>
        <div className="list-detail-detail">
          {query.id ? (
            <InvoiceReviewPanel
              locale={locale}
              purchaseId={query.id}
              backHref={auditHref(locale, "all", filters)}
              onChanged={() => void reload()}
            />
          ) : (
            <p className="muted list-detail-empty">{t("panel.select")}</p>
          )}
        </div>
      </div>
    </>
  );
}
