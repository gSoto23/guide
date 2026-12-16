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
  month: PropertyMonth | null;
}

/**
 * The side column of a house's Resumen (spec 032a FR-016 to FR-019): each card reads its own data,
 * and a card whose read fails says what it can rather than holding the others back. The page reads
 * the benefits and leaves today's stay out when it already shows it at the top (V1 H5).
 */
export function PropertySummaryAside({
  locale,
  propertyId,
  name,
  benefits,
  withToday,
}: {
  locale: string;
  propertyId: string;
  name: string;
  benefits: PropertyBenefits | null;
  withToday: boolean;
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
      read<PropertyMonth>("/month"),
    ]).then(([guide, share, month]) => {
      if (!controller.signal.aborted) setData({ guide, share, month });
    });
    return () => controller.abort();
  }, [workspace, propertyId]);

  if (!workspace || !data) return null;
  return (
    <>
      <GuideStatusCard locale={locale} propertyId={propertyId} guide={data.guide} />
      {withToday ? (
        <TodayStayCard locale={locale} propertyId={propertyId} benefits={benefits} />
      ) : null}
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
