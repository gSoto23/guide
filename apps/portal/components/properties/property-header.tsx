"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { Plan, PropertyDetail } from "@guidesk/contracts";
import { useWide } from "@/lib/use-wide";
import { BackLink } from "../shell/back-link";
import { PropertyCoverCard } from "./property-cover";

/**
 * The top of a house's Resumen (founder 2026-12-16): a small cover, the way back, the name, and
 * the guide's state and plan. The plan shows to owners and admins, who are the ones who read it.
 */
export function PropertyHeader({
  locale,
  property,
  plan,
  canManage,
  onMessage,
}: {
  locale: string;
  property: PropertyDetail;
  plan: Plan | null;
  canManage: boolean;
  onMessage: (message: { kind: "info" | "error"; text: string } | null) => void;
}) {
  const t = useTranslations("properties");
  const plans = useTranslations("plan.names");
  const wide = useWide();
  const status = property.guide?.status ?? "none";
  const removed = property.status === "removed";
  return (
    <header className="house-header">
      {removed ? null : (
        <PropertyCoverCard
          propertyId={property.id}
          cover={property.cover ?? null}
          canManage={canManage}
          onMessage={onMessage}
        />
      )}
      <div className="house-header-text">
        <BackLink
          href={`/${locale}/properties`}
          label={t(wide ? "detail.back" : "detail.backShort")}
        />
        <h1>{property.name}</h1>
        {removed ? null : (
          <p className="property-meta">
            <span className={`badge ${status === "published" ? "badge-success" : "badge-waiting"}`}>
              {t(`summary.guideStatus.${status}`)}
            </span>
            {plan ? (
              <span className="badge badge-neutral">
                {t("summary.plan", { plan: plans(plan) })}
              </span>
            ) : null}
          </p>
        )}
      </div>
      {wide && !removed ? (
        <Link
          className="button button-secondary"
          href={`/${locale}/properties/${property.id}/guide/preview`}
        >
          {t("summary.asGuest")}
        </Link>
      ) : null}
    </header>
  );
}
