"use client";

import { useEffect, useState } from "react";
import type { GuideView, PropertyBenefits, PropertyMonth, ShareOverview } from "@guidesk/contracts";
import { useWorkspace } from "@/lib/use-workspace";
import {
  GuideStatusCard,
  PropertyLinkCard,
  PropertyMonthCard,
  TodayStayCard,
} from "./property-summary-cards";

interface AsideData {
  guide: GuideView | null;
  share: ShareOverview | null;
  benefits: PropertyBenefits | null;
  month: PropertyMonth | null;
}

/**
 * The side column of a house's Resumen (spec 032a FR-016 to FR-019): each card reads its own data,
 * and a card whose read fails says what it can rather than holding the others back.
 */
export function PropertySummaryAside({
  locale,
  propertyId,
  name,
}: {
  locale: string;
  propertyId: string;
  name: string;
}) {
  const workspace = useWorkspace();
  const [data, setData] = useState<AsideData | null>(null);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    const read = <T,>(path: string) =>
      workspace.api.get<T>(`/properties/${propertyId}${path}`, controller.signal).catch(() => null);
    void Promise.all([
      read<GuideView>("/guide"),
      read<ShareOverview>("/share"),
      read<PropertyBenefits>("/benefits"),
      read<PropertyMonth>("/month"),
    ]).then(([guide, share, benefits, month]) => {
      if (!controller.signal.aborted) setData({ guide, share, benefits, month });
    });
    return () => controller.abort();
  }, [workspace, propertyId]);

  if (!workspace || !data) return null;
  return (
    <>
      <GuideStatusCard locale={locale} propertyId={propertyId} guide={data.guide} />
      <TodayStayCard locale={locale} propertyId={propertyId} benefits={data.benefits} />
      {data.month ? (
        <PropertyMonthCard locale={locale} propertyId={propertyId} name={name} month={data.month} />
      ) : null}
      <PropertyLinkCard
        locale={locale}
        propertyId={propertyId}
        share={data.share}
        qrHref={`/api/v1/workspaces/${workspace.workspaceId}/properties/${propertyId}/share/qr.svg`}
      />
    </>
  );
}
