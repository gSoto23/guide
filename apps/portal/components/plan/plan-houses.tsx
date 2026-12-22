"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import type { PlanSummary } from "@guidesk/contracts";
import { house as houseIcon, Icon } from "@guidesk/ui";
import type { WorkspaceApi } from "@/lib/properties-api";
import { formatUsd } from "@/lib/provider/format";
import { HousePlanSelect } from "./house-plan-select";

/**
 * «Plan de cada propiedad» (spec 039, drawings 23 and 24): each active house with its photo, what
 * its plan gives and costs, and the owner's list to change it (spec 034b US2); admins read the plan.
 * A wide page says the replies and the price, a phone the price a month.
 */
export function PlanHouses({
  api,
  locale,
  summary,
  onSaved,
}: {
  api: WorkspaceApi;
  locale: string;
  summary: PlanSummary;
  onSaved: (summary: PlanSummary) => void;
}) {
  const t = useTranslations("plan");
  const id = useId();
  const { properties, billing, planReplies } = summary;
  return (
    <section className="plan-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("perHouseTitle")}</h2>
      {properties.length === 0 ? (
        <p className="card plan-empty muted">{t("noHouses")}</p>
      ) : (
        <ul className="setting-rows plan-houses">
          {properties.map((house) => {
            const amount = formatUsd(locale, house.priceCents);
            // Free's replies are for all time, not a month's (spec 039 FR-111).
            const perMonth =
              house.plan === "free"
                ? t("house.freeReplies", { count: planReplies.freeBase, amount })
                : t("price", { amount });
            return (
              <li key={house.id} className="plan-house">
                {house.cover ? (
                  <img
                    className="plan-house-photo"
                    src={house.cover.smallUrl ?? house.cover.url}
                    alt=""
                    width={46}
                    height={46}
                    loading="lazy"
                  />
                ) : (
                  <span className="plan-house-photo property-thumb-empty" aria-hidden="true">
                    <Icon data={houseIcon} size={22} />
                  </span>
                )}
                <span className="plan-house-text">
                  <strong>{house.name}</strong>
                  <span className="muted plan-wide">
                    {house.plan === "free"
                      ? perMonth
                      : t("house.replies", { count: planReplies[house.plan], amount })}
                  </span>
                  <span className="muted plan-narrow">{perMonth}</span>
                </span>
                {billing.canManage ? (
                  <HousePlanSelect
                    api={api}
                    locale={locale}
                    house={house}
                    summary={summary}
                    hintId={`${id}-asks`}
                    onSaved={onSaved}
                  />
                ) : (
                  <span className="badge badge-neutral">{t(`names.${house.plan}`)}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {billing.canManage && properties.length > 0 ? (
        <p className="setting-note" id={`${id}-asks`}>
          {t("house.asksFirst")}
        </p>
      ) : null}
    </section>
  );
}
