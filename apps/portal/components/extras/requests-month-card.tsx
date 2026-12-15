"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { RequestsMonthSummary } from "@guidesk/contracts";
import { formatMoney } from "@/lib/provider/format";
import type { CurrentWorkspace } from "@/lib/use-workspace";

/** «Este mes»: the month's requests, approved and rejected, and approved amounts (FR-032). */
export function RequestsMonthView({
  locale,
  summary,
}: {
  locale: string;
  summary: RequestsMonthSummary;
}) {
  const t = useTranslations("requests.month");
  return (
    <section className="card" aria-labelledby="requests-month">
      <h2 id="requests-month">{t("title")}</h2>
      <dl className="facts-list">
        <div>
          <dt>{t("total")}</dt>
          <dd>{summary.total}</dd>
        </div>
        <div>
          <dt>{t("approved")}</dt>
          <dd>{summary.approved}</dd>
        </div>
        <div>
          <dt>{t("rejected")}</dt>
          <dd>{summary.rejected}</dd>
        </div>
        <div>
          <dt>{t("amounts")}</dt>
          <dd>
            {summary.approvedAmounts.length === 0
              ? t("noAmounts")
              : summary.approvedAmounts
                  .map((row) => formatMoney(locale, row.amount, row.currency))
                  .join(" · ")}
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function RequestsMonthCard({
  locale,
  workspace,
  version,
}: {
  locale: string;
  workspace: CurrentWorkspace;
  /** Bumped after each answer, so the counts follow. */
  version: number;
}) {
  const [summary, setSummary] = useState<RequestsMonthSummary | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    workspace.api
      .get<RequestsMonthSummary>("/service-requests/summary", controller.signal)
      .then(setSummary)
      .catch(() => undefined);
    return () => controller.abort();
  }, [workspace, version]);
  return summary ? <RequestsMonthView locale={locale} summary={summary} /> : null;
}
