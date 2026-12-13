"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PropertyList } from "@guidesk/contracts";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { PageHeader } from "../shell/page-header";
import { ExtrasTabs } from "./extras-tabs";
import { PropertyExtras } from "./property-extras";

/**
 * Extras › Catálogo por propiedad (spec 032a FR-034): pick a house, then edit its extras as the
 * house's own Extras tab does. `?propertyId=` preselects one.
 */
export function ExtrasCatalog({ locale }: { locale: string }) {
  const t = useTranslations("requests");
  const workspace = useWorkspace();
  const id = useId();
  const [houses, setHouses] = useState<{ id: string; name: string }[] | null>(null);
  const [propertyId, setPropertyId] = useState("");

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
    return () => controller.abort();
  }, [workspace]);

  return (
    <section aria-labelledby={`${id}-title`}>
      <PageHeader title={t("title")} titleId={`${id}-title`} help={t("intro")} />
      <ExtrasTabs locale={locale} current="catalog" />
      {houses === null ? <LoadingSkeleton label={t("catalog.loading")} /> : null}
      {houses?.length === 0 ? (
        <p>
          {t("catalog.none")} <Link href={`/${locale}/properties`}>{t("catalog.properties")}</Link>
        </p>
      ) : null}
      {houses && houses.length > 0 ? (
        <>
          <div className="filter-controls">
            <div className="toolbar-field">
              <label htmlFor={`${id}-house`}>{t("filterProperty")}</label>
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
          </div>
          {propertyId ? (
            <PropertyExtras key={propertyId} locale={locale} propertyId={propertyId} embedded />
          ) : null}
        </>
      ) : null}
    </section>
  );
}
