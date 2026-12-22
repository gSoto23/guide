"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PropertyList } from "@guidesk/contracts";
import type { CurrentWorkspace } from "@/lib/use-workspace";

export interface House {
  id: string;
  name: string;
}

/**
 * The house in the address (`?propertyId=`). Read once mounted, never while rendering: on a client
 * navigation the first render still sees the previous page's address.
 */
const askedHouse = () => new URLSearchParams(window.location.search).get("propertyId") ?? "";

/**
 * Spec 039: the active houses and the one the Extras pages show, «Todas las propiedades» being
 * none. The choice lives in the address, so the three tabs and a reload keep it.
 */
export function useExtrasHouses(workspace: CurrentWorkspace | null) {
  const [houses, setHouses] = useState<House[] | null>(null);
  // null until the address is read: the pages wait for it before loading anything.
  const [propertyId, setPropertyId] = useState<string | null>(null);
  useEffect(() => setPropertyId(askedHouse()), []);

  const choose = useCallback((next: string) => {
    setPropertyId(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("propertyId", next);
    else url.searchParams.delete("propertyId");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    workspace.api
      .get<PropertyList>("/properties?limit=100", controller.signal)
      .then((list) => {
        const active = list.items
          .filter((item) => item.status === "active")
          .map(({ id, name }) => ({ id, name }));
        setHouses(active);
        // A house that is gone, or the only one, means all of them.
        const asked = askedHouse();
        if (asked && (active.length < 2 || !active.some((house) => house.id === asked))) {
          choose("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setHouses([]);
      });
    return () => controller.abort();
  }, [workspace, choose]);

  return { houses, propertyId, choose };
}

/** «Todas las propiedades» and each house; only with two houses or more. */
export function HouseFilter({
  houses,
  propertyId,
  onChoose,
}: {
  houses: House[] | null;
  propertyId: string;
  onChoose: (propertyId: string) => void;
}) {
  const t = useTranslations("requests");
  const id = useId();
  if (!houses || houses.length < 2) return null;
  return (
    <div className="extras-filter">
      <label className="visually-hidden" htmlFor={id}>
        {t("filterProperty")}
      </label>
      <select id={id} value={propertyId} onChange={(event) => onChoose(event.target.value)}>
        <option value="">{t("allProperties")}</option>
        {houses.map((house) => (
          <option key={house.id} value={house.id}>
            {house.name}
          </option>
        ))}
      </select>
    </div>
  );
}
