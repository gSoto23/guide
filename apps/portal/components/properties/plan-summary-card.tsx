import Link from "next/link";
import { useTranslations } from "next-intl";
import type { PlanSummary } from "@guidesk/contracts";
import { costaRicaToday } from "@/lib/money";
import { chargingLine, mixParts } from "@/lib/plan";
import { formatUsd } from "@/lib/provider/format";

/**
 * «Plan de este mes» on H3 (spec 034a FR-010; spec 032a FR-013): the month's total in USD, when
 * Guidesk charges (spec 034b B6), the plan mix («2 Pro · 1 Business · 1 Free»), the
 * AI replies used this month and «Ver plan ›». For those who manage the account only; the API
 * refuses invitados.
 */
export function PlanSummaryCard({ locale, summary }: { locale: string; summary: PlanSummary }) {
  const t = useTranslations("properties.list.planCard");
  const plan = useTranslations("plan");
  const mix = mixParts(summary.mix)
    .map(({ plan: name, count }) => `${count} ${plan(`names.${name}`)}`)
    .join(" · ");
  const charging = chargingLine(locale, summary.billing.firstMonth, costaRicaToday());
  return (
    <section className="card plan-summary-card" aria-labelledby="plan-summary-title">
      <h2 id="plan-summary-title">{t("title")}</h2>
      <p>
        <strong>{t("total", { amount: formatUsd(locale, summary.totalCents) })}</strong>
      </p>
      <p className="muted">
        {charging.key === "chargesFrom"
          ? plan("chargesFrom", { date: charging.date })
          : plan(charging.key)}
      </p>
      {mix ? <p className="muted">{mix}</p> : null}
      <p>{t("replies", { used: summary.aiReplies.used, limit: summary.aiReplies.limit })}</p>
      <Link href={`/${locale}/settings/plan`}>{plan("link")}</Link>
    </section>
  );
}
