"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PlanSummary } from "@guidesk/contracts";
import type { WorkspaceApi } from "@/lib/properties-api";
import { formatUsd } from "@/lib/provider/format";
import { HousePlanSelect } from "./house-plan-select";

/**
 * «Plan» in the house's data (spec 034b US2): the owner changes it here as on «Plan»; admins read
 * it. A removed house has no plan to show, so the row stays away.
 */
export function HousePlanRow({
  api,
  locale,
  propertyId,
}: {
  api: WorkspaceApi;
  locale: string;
  propertyId: string;
}) {
  const t = useTranslations("plan");
  const id = useId();
  const [summary, setSummary] = useState<PlanSummary | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    api.get<PlanSummary>("/plan", controller.signal).then(setSummary, () => undefined);
    return () => controller.abort();
  }, [api]);

  const house = summary?.properties.find((item) => item.id === propertyId);
  if (!summary || !house) return null;
  return (
    <>
      <dt>{t("title")}</dt>
      <dd className="house-plan">
        {summary.billing.canManage ? (
          <HousePlanSelect
            api={api}
            locale={locale}
            house={house}
            summary={summary}
            hintId={`${id}-asks`}
            onSaved={setSummary}
          />
        ) : (
          t(`names.${house.plan}`)
        )}{" "}
        {t("price", { amount: formatUsd(locale, house.priceCents) })}
        {summary.billing.canManage ? (
          <span className="bar-note muted" id={`${id}-asks`}>
            {t("house.asksFirst")}
          </span>
        ) : null}
      </dd>
    </>
  );
}
