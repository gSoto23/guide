"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import type { Plan, PlanSummary } from "@guidesk/contracts";
import { newHousePlans } from "@/lib/plan";
import { formatUsd } from "@/lib/provider/format";
import { PlanLink } from "./plan-link";

/**
 * The plan of a house being created (spec 034b US2): the owner with a card picks it, and nothing is
 * chosen for them when it would cost. Without a card, the house is Free while there is room.
 */
export function NewHousePlan({
  locale,
  summary,
  value,
  onChange,
}: {
  locale: string;
  summary: PlanSummary;
  value: Plan | "";
  onChange: (plan: Plan) => void;
}) {
  const t = useTranslations("plan");
  const id = useId();
  if (!summary.billing.canManage) return null;
  if (!summary.billing.card) {
    return (
      <p className="muted">
        {t("cardNeeded")} <PlanLink locale={locale} />
      </p>
    );
  }
  const plans = newHousePlans(summary);
  const label = (plan: Plan) =>
    plan === "free"
      ? t("names.free")
      : t("newHouse.option", {
          plan: t(`names.${plan}`),
          amount: formatUsd(
            locale,
            plan === "pro" ? summary.prices.proCents : summary.prices.businessCents,
          ),
        });
  return (
    <div>
      <label htmlFor={id}>
        {t("newHouse.label")} <span aria-hidden="true">*</span>
        <select
          id={id}
          required
          value={value}
          aria-describedby={`${id}-hint`}
          onChange={(event) => onChange(event.target.value as Plan)}
        >
          <option value="" disabled>
            {t("newHouse.choose")}
          </option>
          {plans.map((plan) => (
            <option key={plan} value={plan}>
              {label(plan)}
            </option>
          ))}
        </select>
      </label>
      <p className="field-hint" id={`${id}-hint`}>
        {plans.includes("free")
          ? t("freeHint")
          : t("house.freeFull", { limit: summary.free.limit })}
      </p>
    </div>
  );
}
