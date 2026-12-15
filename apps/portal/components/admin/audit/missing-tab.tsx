"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { AuditCounts, MissingReportRow } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { auditHref, formatMoment } from "@/lib/admin/audit";
import { formatColones, formatShortDay } from "@/lib/provider/format";
import { useAdminWrite } from "../admin-actions";
import { DemoBadge } from "../demo";
import { TextDialog } from "./audit-dialogs";
import { useAuditPage } from "./use-audit-page";

/**
 * One guest report (spec 033 FR-025, FR-026, UI plan A4 `MissingPurchaseItem`): the business, the
 * day, the approximate amount, the guest's note and the masked code, with the code's purchases.
 */
export function MissingPurchaseItem({
  locale,
  report,
  onReview,
}: {
  locale: string;
  report: MissingReportRow;
  onReview: () => void;
}) {
  const t = useTranslations("admin.audit");
  return (
    <article className="card audit-card" aria-label={report.business.name}>
      <p className="audit-card-head">
        <strong>{report.business.name}</strong>
        {report.business.demo ? <DemoBadge /> : null}
      </p>
      <p>
        {t("missing.row", {
          date: formatShortDay(locale, report.purchaseDate),
          amount: formatColones(locale, report.approxAmountCrc),
        })}
      </p>
      <p className="muted">
        {report.note ? t("missing.note", { note: report.note }) : t("missing.noNote")}
      </p>
      <p className="muted">
        {t("code", { code: report.code.masked })} ·{" "}
        {t("missing.reported", { date: formatMoment(locale, report.createdAt) })}
      </p>
      {report.review ? (
        <p className="audit-review">
          {t("reviewedNote", { note: report.review.note })}
          <span className="muted">
            {" "}
            {t("reviewedBy", {
              name: report.review.by ?? t("someone"),
              date: formatMoment(locale, report.review.at),
            })}
          </span>
        </p>
      ) : null}
      <div className="row-actions">
        {report.code.codeId ? (
          <Link
            href={auditHref(locale, "all", { codeId: report.code.codeId })}
            className="button button-quiet"
          >
            {t("missing.viewPurchases")}
            <span className="visually-hidden"> {report.business.name}</span>
          </Link>
        ) : null}
        {report.review ? null : (
          <button type="button" className="button button-secondary" onClick={onReview}>
            {t("warnings.review")}
            <span className="visually-hidden"> {report.business.name}</span>
          </button>
        )}
      </div>
    </article>
  );
}

/** «¿Falta una compra?» (spec 033 US4): pending reports oldest first, or the reviewed ones. */
export function MissingTab({
  locale,
  includeDemo,
  onCounts,
}: {
  locale: string;
  includeDemo: boolean;
  onCounts: (counts: AuditCounts) => void;
}) {
  const t = useTranslations("admin.audit");
  const write = useAdminWrite();
  const [status, setStatus] = useState<"pending" | "reviewed">("pending");
  const [reviewing, setReviewing] = useState<MissingReportRow | null>(null);
  const { data, items, failed, reload, more } = useAuditPage<MissingReportRow>(
    `/api/v1/admin/missing-reports?status=${status}`,
    includeDemo,
    onCounts,
  );

  async function review(report: MissingReportRow, note: string) {
    const done = await write(() =>
      apiFetch<MissingReportRow>(`/api/v1/admin/missing-reports/${report.id}/review`, {
        method: "POST",
        body: { note },
      }),
    );
    if (!done) return;
    setReviewing(null);
    await reload();
  }

  return (
    <section aria-labelledby="audit-missing">
      <h2 id="audit-missing">{t("missing.title")}</h2>
      <p className="muted">{t("missing.help")}</p>
      <div className="segmented" role="group" aria-label={t("filters.label")}>
        {(["pending", "reviewed"] as const).map((value) => (
          <button
            key={value}
            type="button"
            className="button"
            aria-pressed={status === value}
            onClick={() => setStatus(value)}
          >
            {t(`filters.${value}`)}
          </button>
        ))}
      </div>
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!data && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {data && items.length === 0 ? (
        <p className="muted">
          {status === "pending" ? t("missing.empty") : t("missing.emptyReviewed")}
        </p>
      ) : null}
      <ul className="audit-list">
        {items.map((report) => (
          <li key={report.id}>
            <MissingPurchaseItem
              locale={locale}
              report={report}
              onReview={() => setReviewing(report)}
            />
          </li>
        ))}
      </ul>
      {more ? (
        <button type="button" className="button button-secondary" onClick={() => void more()}>
          {t("loadMore")}
        </button>
      ) : null}
      {reviewing ? (
        <TextDialog
          title={t("note.title")}
          label={t("note.label")}
          help={t("note.help")}
          confirm={t("note.confirm")}
          cancel={t("note.cancel")}
          onSubmit={(note) => review(reviewing, note)}
          onCancel={() => setReviewing(null)}
        />
      ) : null}
    </section>
  );
}
