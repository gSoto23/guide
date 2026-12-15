"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { AuditWarningRow } from "@guidesk/contracts";
import { auditHref, formatMoment } from "@/lib/admin/audit";
import { formatShortDay } from "@/lib/provider/format";
import { DemoBadge } from "../demo";

/**
 * One warning (spec 033 FR-014 to FR-016, UI plan A4 `AuditWarningCard`): the rule in words, the
 * masked code, the businesses and the time; «Ver compras ›»; «Marcar revisado» or the review; and
 * «Levantar pausa» while a paused business waits for staff.
 */
export function AuditWarningCard({
  locale,
  warning,
  onReview,
  onLift,
}: {
  locale: string;
  warning: AuditWarningRow;
  onReview: () => void;
  onLift: () => void;
}) {
  const t = useTranslations("admin.audit");
  const { detail } = warning;
  const rule = t(`warnings.rules.${warning.rule}`, {
    count:
      warning.rule === "points_shortfall" ? (detail.missingPoints ?? 0) : (detail.purchases ?? 0),
    minutes: detail.minutes ?? 0,
    day: detail.day ? formatShortDay(locale, detail.day) : "",
  });
  const purchases = warning.code?.codeId
    ? auditHref(locale, "all", { codeId: warning.code.codeId })
    : auditHref(locale, "all", { businessId: warning.businesses[0]?.id });
  const subject = warning.businesses[0]?.name ?? rule;

  return (
    <article className="card audit-card" aria-label={rule}>
      <p className="audit-card-head">
        <strong>{rule}</strong>
        {warning.paused ? (
          <span className="badge badge-waiting">{t("warnings.paused")}</span>
        ) : null}
      </p>
      <p className="muted">
        {warning.code ? t("code", { code: warning.code.masked }) : t("noCode")} ·{" "}
        {formatMoment(locale, warning.createdAt)}
      </p>
      <p>
        {warning.businesses.map((business, index) => (
          <span key={business.id}>
            {index > 0 ? ", " : null}
            {business.name}
            {business.demo ? <DemoBadge /> : null}
          </span>
        ))}
      </p>
      {warning.review ? (
        <p className="audit-review">
          {t("reviewedNote", { note: warning.review.note })}
          <span className="muted">
            {" "}
            {t("reviewedBy", {
              name: warning.review.by ?? t("someone"),
              date: formatMoment(locale, warning.review.at),
            })}
          </span>
        </p>
      ) : null}
      <div className="row-actions">
        <Link href={purchases} className="button button-quiet">
          {t("warnings.viewPurchases")}
          <span className="visually-hidden"> {subject}</span>
        </Link>
        {warning.paused ? (
          <button type="button" className="button button-secondary" onClick={onLift}>
            {t("warnings.lift")}
            <span className="visually-hidden"> {subject}</span>
          </button>
        ) : null}
        {warning.review ? null : (
          <button type="button" className="button button-secondary" onClick={onReview}>
            {t("warnings.review")}
            <span className="visually-hidden"> {rule}</span>
          </button>
        )}
      </div>
    </article>
  );
}
