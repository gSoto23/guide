import { useId } from "react";
import { useTranslations } from "next-intl";
import type { PlanSummary } from "@guidesk/contracts";
import { PLANS } from "@/lib/plan";
import { formatUsd } from "@/lib/provider/format";

/**
 * «Precio al mes, por casa» (spec 039, drawing 23): what each plan costs the account per house and
 * gives, at its prices (volume prices when staff set them, spec 034a).
 */
export function PlanPrices({ locale, summary }: { locale: string; summary: PlanSummary }) {
  const t = useTranslations("plan");
  const id = useId();
  const { prices, planReplies, free } = summary;
  const cents = { free: 0, pro: prices.proCents, business: prices.businessCents };
  return (
    <section className="plan-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("pricesTitle")}</h2>
      <ul className="plan-prices">
        {PLANS.map((plan) => (
          <li key={plan}>
            <p className="plan-price-head">
              <strong>{t(`names.${plan}`)}</strong>
              <strong>{formatUsd(locale, cents[plan])}</strong>
            </p>
            <p className="plan-line muted">
              <span>
                {plan === "free"
                  ? t("prices.freeReplies", { count: planReplies.freeBase })
                  : t("prices.replies", { count: planReplies[plan] })}
              </span>
              <span>
                {plan === "free"
                  ? t("prices.freeHouses", { limit: free.limit })
                  : t("prices.unlimited")}
              </span>
            </p>
          </li>
        ))}
      </ul>
      {prices.volume ? <p className="setting-note">{t("volume")}</p> : null}
    </section>
  );
}
