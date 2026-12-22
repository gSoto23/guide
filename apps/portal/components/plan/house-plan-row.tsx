"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import type { PlanSummary } from "@guidesk/contracts";
import type { WorkspaceApi } from "@/lib/properties-api";
import { formatUsd } from "@/lib/provider/format";
import { HousePlanSelect } from "./house-plan-select";

/**
 * «Plan» at the end of the house's data (spec 034b US2): the owner changes it here as on «Plan»;
 * admins read it.
 */
export function HousePlanRow({
  api,
  locale,
  propertyId,
  summary,
  onSaved,
}: {
  api: WorkspaceApi;
  locale: string;
  propertyId: string;
  summary: PlanSummary;
  onSaved: (summary: PlanSummary) => void;
}) {
  const t = useTranslations("plan");
  const id = useId();
  const house = summary.properties.find((item) => item.id === propertyId);
  if (!house) return null;
  return (
    <div className="house-data-plan">
      <h3>{t("title")}</h3>
      {summary.billing.canManage ? (
        <HousePlanSelect
          api={api}
          locale={locale}
          house={house}
          summary={summary}
          hintId={`${id}-asks`}
          onSaved={onSaved}
        />
      ) : (
        <strong>{t(`names.${house.plan}`)}</strong>
      )}
      <span className="muted">
        {house.plan === "free"
          ? t("house.freeReplies", {
              count: summary.planReplies.freeBase,
              amount: formatUsd(locale, house.priceCents),
            })
          : t("price", { amount: formatUsd(locale, house.priceCents) })}
      </span>
      {summary.billing.canManage ? (
        <span className="bar-note muted" id={`${id}-asks`}>
          {t("house.asksFirst")}
        </span>
      ) : null}
    </div>
  );
}
