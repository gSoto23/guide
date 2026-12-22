"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { AuditCounts, AuditPurchaseRow } from "@guidesk/contracts";
import { formatDistance } from "@guidesk/domain";
import { auditHref, formatMoment, isFlagged } from "@/lib/admin/audit";
import { formatColones } from "@/lib/provider/format";
import { useWide } from "@/lib/use-wide";
import type { AllPurchasesQuery } from "./all-filters";
import { InvoiceReviewPanel } from "./invoice-review-panel";
import { useAuditPage } from "./use-audit-page";

/**
 * The badges a purchase row carries, each a word, not only a colour (FR-017 to FR-019, FR-028).
 * «Por revisar» shows only where rows of every review state mix (`withPending`).
 */
export function PurchaseFlags({
  row,
  withPending = false,
}: {
  row: AuditPurchaseRow;
  withPending?: boolean;
}) {
  const t = useTranslations("admin.audit");
  const locale = useLocale();
  return (
    <span className="purchase-row-flags">
      {row.location.kind === "away" ? (
        <span className="badge badge-waiting">
          {t("location.away", { distance: formatDistance(row.location.meters, locale) })}
        </span>
      ) : null}
      {row.late ? <span className="badge badge-waiting">{t("flags.late")}</span> : null}
      {row.oddTime ? <span className="badge badge-waiting">{t("flags.oddTime")}</span> : null}
      {row.codeWarned ? <span className="badge badge-waiting">{t("flags.codeWarned")}</span> : null}
      {/* Spec 039 FR-032: a fact, not an alert, so it keeps the plain badge. */}
      {row.hasPhoto ? null : <span className="badge">{t("flags.noPhoto")}</span>}
      {row.review !== "pending" || withPending ? (
        <span className="badge">{t(`review.${row.review}`)}</span>
      ) : null}
    </span>
  );
}

/**
 * One row of an A4 list (spec 039, drawing 05): the business and the amount, then the day and
 * what to look at; the whole row is the link, and the open one is marked.
 */
export function PurchaseRow({
  href,
  current,
  flagged = false,
  name,
  amount,
  when,
  children,
}: {
  href: string;
  current: boolean;
  flagged?: boolean;
  name: string;
  amount: string;
  when: string;
  children?: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={flagged ? "purchase-row is-flagged" : "purchase-row"}
    >
      <span className="purchase-row-line">
        <span className="purchase-row-name">{name}</span>
        <span className="purchase-row-amount">{amount}</span>
      </span>
      <span className="purchase-row-line">
        <span className="muted">{when}</span>
        {children}
      </span>
    </Link>
  );
}

/**
 * «Por revisar» (spec 033 US3; FR-009, FR-017; spec 039 drawing 05): every purchase to review,
 * flagged ones first, by business and «Sin foto» when chosen, beside the selected one's panel from
 * 1024 px; on phones the panel is its own view.
 */
export function InvoicesTab({
  locale,
  query,
  counts,
  onCounts,
}: {
  locale: string;
  query: AllPurchasesQuery;
  counts: AuditCounts | null;
  onCounts: (counts: AuditCounts) => void;
}) {
  const t = useTranslations("admin.audit");
  const filters = { businessId: query.businessId, photo: query.photo };
  const path = [
    "/api/v1/admin/purchases?tab=invoices",
    query.businessId ? `businessId=${query.businessId}` : null,
    query.photo ? `photo=${query.photo}` : null,
  ]
    .filter(Boolean)
    .join("&");
  const { data, items, failed, reload, more } = useAuditPage<AuditPurchaseRow>(path, onCounts);
  const wide = useWide();
  // Spec 039 review: from 1024 px the list opens with its first purchase in the panel. The address
  // stays the list's and focus stays put until staff pick one; on a phone the list comes first.
  const selected = query.id ?? (wide ? items[0]?.id : undefined);
  const index = items.findIndex((row) => row.id === selected);
  const total =
    more && counts && !query.businessId && !query.photo ? counts.invoices : items.length;

  return (
    <div className="list-detail" data-view={query.id ? "detail" : "list"}>
      <section className="list-detail-list purchase-list-card" aria-labelledby="audit-invoices">
        <h2 id="audit-invoices" className="visually-hidden">
          {t("invoices.title")}
        </h2>
        <p className="muted purchase-list-note">{t("invoices.help")}</p>
        {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
        {!data && !failed ? (
          <p className="muted purchase-list-note" role="status">
            {t("loading")}
          </p>
        ) : null}
        {data && items.length === 0 ? (
          <p className="muted purchase-list-note">{t("invoices.empty")}</p>
        ) : null}
        <ul className="purchase-list">
          {items.map((row) => (
            <li key={row.id}>
              <PurchaseRow
                href={auditHref(locale, "invoices", { ...filters, id: row.id })}
                current={row.id === selected}
                flagged={isFlagged(row)}
                name={row.business.name}
                amount={formatColones(locale, row.totalCrc)}
                when={formatMoment(locale, row.deviceTime)}
              >
                <PurchaseFlags row={row} />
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
        {selected ? (
          <InvoiceReviewPanel
            locale={locale}
            purchaseId={selected}
            position={index >= 0 ? { index: index + 1, total } : null}
            backHref={auditHref(locale, "invoices", filters)}
            onChanged={() => void reload()}
          />
        ) : (
          <p className="muted list-detail-empty">{t("panel.select")}</p>
        )}
      </div>
    </div>
  );
}
