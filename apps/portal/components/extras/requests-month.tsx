"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { RequestsMonthSummary } from "@guidesk/contracts";
import { costaRicaMonth, monthTitle } from "@/lib/extras";
import { formatMoney } from "@/lib/provider/format";
import type { CurrentWorkspace } from "@/lib/use-workspace";

/** The approved amounts of a month, one per currency: «USD 310 · ₡15 000». */
export function approvedAmounts(locale: string, summary: RequestsMonthSummary): string {
  return summary.approvedAmounts
    .map((row) => formatMoney(locale, row.amount, row.currency))
    .join(" · ");
}

/**
 * The month's card beside «Ya aprobados, por cumplir» (spec 039, drawing 17; FR-032): the month's
 * name, what was approved in every currency, and how many requests were approved and rejected.
 * Its space stays while the numbers load, so nothing below jumps.
 */
export function RequestsMonthView({
  locale,
  month,
  summary,
}: {
  locale: string;
  month: string;
  summary: RequestsMonthSummary | null;
}) {
  const t = useTranslations("requests.month");
  const id = useId();
  return (
    <section className="requests-month" aria-labelledby={id}>
      <h2 id={id}>{monthTitle(month, locale)}</h2>
      <div className="requests-month-card">
        {summary ? (
          <>
            <p className="requests-month-label">{t("approved")}</p>
            <p className="requests-month-amount">
              {summary.approvedAmounts.length === 0 ? (
                <span className="muted">{t("noAmounts")}</span>
              ) : (
                approvedAmounts(locale, summary)
              )}
            </p>
            <dl>
              <div>
                <dt>{t("approvedCount")}</dt>
                <dd>{summary.approved}</dd>
              </div>
              <div>
                <dt>{t("rejected")}</dt>
                <dd>{summary.rejected}</dd>
              </div>
            </dl>
          </>
        ) : null}
      </div>
    </section>
  );
}

export function RequestsMonth({
  locale,
  workspace,
  propertyId,
  version,
}: {
  locale: string;
  workspace: CurrentWorkspace;
  /** One house's numbers; empty for every house. */
  propertyId: string;
  /** Bumped after each answer, so the counts follow. */
  version: number;
}) {
  const [summary, setSummary] = useState<RequestsMonthSummary | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const query = propertyId ? `?propertyId=${encodeURIComponent(propertyId)}` : "";
    workspace.api
      .get<RequestsMonthSummary>(`/service-requests/summary${query}`, controller.signal)
      .then(setSummary)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [workspace, propertyId, version]);
  return failed && !summary ? null : (
    <RequestsMonthView
      locale={locale}
      month={summary?.month ?? costaRicaMonth(new Date().toISOString())}
      summary={summary}
    />
  );
}
