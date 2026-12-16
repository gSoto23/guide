"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { RequestsMonthSummary } from "@guidesk/contracts";
import { formatMoney } from "@/lib/provider/format";
import type { CurrentWorkspace } from "@/lib/use-workspace";

const strong = { b: (chunks: ReactNode) => <strong>{chunks}</strong> };

/**
 * «Este mes» as one strip: the month's requests, approved and rejected, and the approved amounts in
 * every currency (FR-032). Its space stays while the numbers load, so the list below doesn't jump.
 */
export function RequestsMonthView({
  locale,
  summary,
}: {
  locale: string;
  summary: RequestsMonthSummary | null;
}) {
  const t = useTranslations("requests.month");
  return (
    <section className="requests-month" aria-labelledby="requests-month">
      <h2 id="requests-month">{t("title")}</h2>
      {summary ? (
        <ul className="list-plain">
          <li>{t.rich("total", { ...strong, count: summary.total })}</li>
          <li>{t.rich("approved", { ...strong, count: summary.approved })}</li>
          <li>{t.rich("rejected", { ...strong, count: summary.rejected })}</li>
          <li>
            {summary.approvedAmounts.length === 0
              ? t("noAmounts")
              : t.rich("amounts", {
                  ...strong,
                  amounts: summary.approvedAmounts
                    .map((row) => formatMoney(locale, row.amount, row.currency))
                    .join(" · "),
                })}
          </li>
        </ul>
      ) : null}
    </section>
  );
}

export function RequestsMonth({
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
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    workspace.api
      .get<RequestsMonthSummary>("/service-requests/summary", controller.signal)
      .then(setSummary)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [workspace, version]);
  return failed && !summary ? null : <RequestsMonthView locale={locale} summary={summary} />;
}
