import Link from "next/link";
import { useTranslations } from "next-intl";
import type { PlanSummary } from "@guidesk/contracts";

/**
 * The workspace's plan and the AI replies used this month (spec 032a FR-013), linking to «Plan y
 * límites». Per-house plans and prices come with spec 034.
 */
export function PlanSummaryCard({ locale, summary }: { locale: string; summary: PlanSummary }) {
  const t = useTranslations("properties.list.planCard");
  const plan = useTranslations("plan");
  const replies = summary.limits.aiReplies;
  return (
    <section className="card plan-summary-card" aria-labelledby="plan-summary-title">
      <h2 id="plan-summary-title">{t("title", { plan: plan(`names.${summary.plan}`) })}</h2>
      <p>{t("replies", { used: replies.used, limit: replies.limit })}</p>
      <Link href={`/${locale}/settings/plan`}>{plan("link")}</Link>
    </section>
  );
}
