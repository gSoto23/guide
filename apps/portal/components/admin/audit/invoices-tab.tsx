"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { AuditCounts, AuditPurchaseRow } from "@guidesk/contracts";
import { formatDistance } from "@guidesk/domain";
import { auditHref, formatMoment, isFlagged } from "@/lib/admin/audit";
import { formatColones } from "@/lib/provider/format";
import { DemoBadge } from "../demo";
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
    <span className="business-row-pills">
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
 * «Facturas por revisar» (spec 033 US3; FR-009, FR-017): every purchase to review, flagged ones
 * first, beside the selected one's panel from 1024 px; on phones the panel is its own view.
 */
export function InvoicesTab({
  locale,
  selected,
  includeDemo,
  onCounts,
}: {
  locale: string;
  selected: string | undefined;
  includeDemo: boolean;
  onCounts: (counts: AuditCounts) => void;
}) {
  const t = useTranslations("admin.audit");
  const { data, items, failed, reload, more } = useAuditPage<AuditPurchaseRow>(
    "/api/v1/admin/purchases?tab=invoices",
    includeDemo,
    onCounts,
  );
  const money = (amount: number) => formatColones(locale, amount);

  return (
    <div className="list-detail" data-view={selected ? "detail" : "list"}>
      <section className="list-detail-list" aria-labelledby="audit-invoices">
        <h2 id="audit-invoices">{t("invoices.title")}</h2>
        <p className="muted">{t("invoices.help")}</p>
        {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
        {!data && !failed ? (
          <p className="muted" role="status">
            {t("loading")}
          </p>
        ) : null}
        {data && items.length === 0 ? <p className="muted">{t("invoices.empty")}</p> : null}
        <ul className="business-list">
          {items.map((row) => (
            <li key={row.id}>
              <Link
                href={auditHref(locale, "invoices", { id: row.id })}
                aria-current={row.id === selected ? "page" : undefined}
                className={isFlagged(row) ? "business-row audit-row-flagged" : "business-row"}
              >
                <span className="business-row-name">
                  {row.business.name} {row.business.demo ? <DemoBadge /> : null}
                </span>
                <span className="muted">
                  {formatMoment(locale, row.deviceTime)} · {money(row.totalCrc)} · {row.code.masked}
                </span>
                <PurchaseFlags row={row} />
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
      <div className="list-detail-detail">
        {selected ? (
          <InvoiceReviewPanel
            locale={locale}
            purchaseId={selected}
            backHref={auditHref(locale, "invoices")}
            onChanged={() => void reload()}
          />
        ) : (
          <p className="muted list-detail-empty">{t("panel.select")}</p>
        )}
      </div>
    </div>
  );
}
