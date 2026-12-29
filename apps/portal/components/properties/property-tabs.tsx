"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { PropertyDetail } from "@guidesk/contracts";
import {
  centredScroll,
  currentPropertyTab,
  hiddenEdges,
  PROPERTY_TABS,
  propertyTabHref,
} from "@/lib/property-tabs";
import { SUPPORT_TABS } from "@/lib/support";
import { useWorkspace } from "@/lib/use-workspace";

/**
 * The house's sub-navigation (spec 032a FR-014, C10): seven underlined tabs on every page of a
 * property, the current one marked, scrolling sideways on phones. Pages other than Resumen show
 * the house's name above them; Resumen has it as its title. The name's line keeps its height on
 * every tab and while the name loads, so the tabs never move (spec 041 FR-024). On a phone the current tab is
 * scrolled into the middle and the row's edges fade while more tabs hide there (spec 035 FR-017).
 */
export function PropertyTabs({ locale, propertyId }: { locale: string; propertyId: string }) {
  const t = useTranslations("properties.tabs");
  const workspace = useWorkspace();
  const tabs = workspace?.role === "support" ? SUPPORT_TABS : PROPERTY_TABS;
  const pathname = usePathname() ?? "";
  const current = currentPropertyTab(pathname, propertyId);
  const row = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState<ReturnType<typeof hiddenEdges>>("none");

  useEffect(() => {
    const list = row.current;
    if (!list) return;
    const update = () =>
      setEdges(
        hiddenEdges({
          scrollLeft: list.scrollLeft,
          width: list.clientWidth,
          scrollWidth: list.scrollWidth,
        }),
      );
    const active = list.querySelector<HTMLElement>('[aria-current="page"]');
    if (active) {
      list.scrollLeft = centredScroll(
        { left: active.offsetLeft, width: active.offsetWidth },
        { width: list.clientWidth, scrollWidth: list.scrollWidth },
      );
    }
    update();
    list.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      list.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [current]);

  return (
    <nav className="property-tabs" aria-label={t("label")}>
      <p className="property-tabs-name">
        {current === "summary" ? null : <PropertyName propertyId={propertyId} />}
      </p>
      <ul ref={row} data-hidden={edges}>
        {tabs.map((tab) => (
          <li key={tab}>
            <Link
              href={propertyTabHref(locale, propertyId, tab)}
              aria-current={tab === current ? "page" : undefined}
            >
              {t(tab)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function PropertyName({ propertyId }: { propertyId: string }) {
  const workspace = useWorkspace();
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    workspace.api
      .get<PropertyDetail>(`/properties/${propertyId}`, controller.signal)
      .then((property) => setName(property.name))
      .catch(() => undefined);
    return () => controller.abort();
  }, [workspace, propertyId]);
  return name;
}
