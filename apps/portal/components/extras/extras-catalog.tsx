"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PropertyList, ServiceRequestPage } from "@guidesk/contracts";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { ExtrasHeader } from "./extras-header";
import { PropertyExtras } from "./property-extras";

/**
 * Extras › Lo que ofreces (spec 032a FR-034, redesigned 2026-12-16): pick a house, then edit its
 * extras as the house's own Extras tab does. `?propertyId=` preselects one.
 */
export function ExtrasCatalog({ locale }: { locale: string }) {
  const t = useTranslations("requests");
  const workspace = useWorkspace();
  const id = useId();
  const [houses, setHouses] = useState<{ id: string; name: string }[] | null>(null);
  const [propertyId, setPropertyId] = useState("");
  const [waiting, setWaiting] = useState<number | null>(null);
  // «Agregar un extra» belongs to the house's catalog but sits on the house select's line.
  const [addSlot, setAddSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    workspace.api
      .get<PropertyList>("/properties?limit=100", controller.signal)
      .then((list) => {
        const active = list.items
          .filter((item) => item.status === "active")
          .map(({ id: houseId, name }) => ({ id: houseId, name }));
        const asked = new URLSearchParams(window.location.search).get("propertyId");
        setHouses(active);
        setPropertyId(active.find((house) => house.id === asked)?.id ?? active[0]?.id ?? "");
      })
      .catch(() => setHouses([]));
    workspace.api
      .get<ServiceRequestPage>("/service-requests?status=waiting", controller.signal)
      .then((page) => setWaiting(page.waiting))
      .catch(() => undefined);
    return () => controller.abort();
  }, [workspace]);

  return (
    <section aria-labelledby={`${id}-title`}>
      <ExtrasHeader locale={locale} current="catalog" waiting={waiting} titleId={`${id}-title`} />
      {houses === null ? <LoadingSkeleton label={t("catalog.loading")} /> : null}
      {houses?.length === 0 ? (
        <p>
          {t("catalog.none")} <Link href={`/${locale}/properties`}>{t("catalog.properties")}</Link>
        </p>
      ) : null}
      {houses && houses.length > 0 ? (
        <>
          <div className="extras-bar extras-bar-house">
            <div>
              <label className="visually-hidden" htmlFor={`${id}-house`}>
                {t("filterProperty")}
              </label>
              <select
                id={`${id}-house`}
                value={propertyId}
                onChange={(event) => setPropertyId(event.target.value)}
              >
                {houses.map((house) => (
                  <option key={house.id} value={house.id}>
                    {house.name}
                  </option>
                ))}
              </select>
            </div>
            <div ref={setAddSlot} />
          </div>
          {propertyId ? (
            <PropertyExtras
              key={propertyId}
              locale={locale}
              propertyId={propertyId}
              addSlot={addSlot}
            />
          ) : null}
        </>
      ) : null}
    </section>
  );
}
