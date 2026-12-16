"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { PropertyDetail } from "@guidesk/contracts";
import { useHashTarget } from "@/lib/use-hash-target";
import { useWorkspace } from "@/lib/use-workspace";
import { CalendarFeeds } from "../properties/calendar-feeds";
import { StaysList } from "../properties/stays-list";

/**
 * «Próximas estadías» and «Calendarios» of one house, under its month (founder 2026-12-16; they
 * were on the house's Resumen). Owners and admins see the calendar links; everyone sees the stays.
 * A change in either tells the month above to read its stays again.
 */
export function HouseCalendars({
  locale,
  propertyId,
  onStaysChanged,
}: {
  locale: string;
  propertyId: string;
  onStaysChanged: () => void;
}) {
  const t = useTranslations("calendar");
  const workspace = useWorkspace();
  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [version, setVersion] = useState(0);
  const api = workspace?.api;

  useEffect(() => {
    if (!api) return;
    const controller = new AbortController();
    api
      .get<PropertyDetail>(`/properties/${propertyId}`, controller.signal)
      .then(setProperty, () => undefined);
    return () => controller.abort();
  }, [api, propertyId]);

  // «Conectar calendario» and the old addresses of the two blocks land on them.
  useHashTarget(property !== null);
  if (!workspace || !property) return null;
  return (
    <div className="house-calendars">
      <p className="house-calendars-name">
        <strong>{property.name}</strong>
        {" · "}
        <Link href={`/${locale}/properties/${propertyId}`}>{t("openHouse")}</Link>
      </p>
      <div className="house-calendars-columns">
        <StaysList
          propertyId={propertyId}
          checkInTime={property.checkInTime}
          checkoutTime={property.checkoutTime}
          timeZone={property.timeZone}
          version={version}
          onChanged={onStaysChanged}
        />
        {workspace.canManage ? (
          <CalendarFeeds
            propertyId={propertyId}
            onStaysChanged={() => {
              setVersion((current) => current + 1);
              onStaysChanged();
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
