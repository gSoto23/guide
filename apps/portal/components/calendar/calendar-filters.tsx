"use client";

import { useId, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { CalendarFilters } from "@/lib/calendar";
import { Modal } from "../modal";
import { channelName } from "./calendar-legend";

/** «Propiedad», «Canal» and «Mostrar canceladas»: inline on a desktop, in a sheet on a phone. */
export function FilterControls({
  filters,
  properties,
  channels,
  onChange,
}: {
  filters: CalendarFilters;
  properties: { id: string; name: string }[];
  channels: string[];
  onChange: (filters: CalendarFilters) => void;
}) {
  const t = useTranslations("calendar");
  return (
    <>
      <label className="calendar-filter">
        <span>{t("property")}</span>
        <select
          value={filters.propertyId}
          onChange={(event) => onChange({ ...filters, propertyId: event.target.value })}
        >
          <option value="">{t("allProperties")}</option>
          {properties.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label className="calendar-filter">
        <span>{t("channel")}</span>
        <select
          value={filters.channel}
          onChange={(event) => onChange({ ...filters, channel: event.target.value })}
        >
          <option value="">{t("allChannels")}</option>
          {channels.map((channel) => (
            <option key={channel} value={channel}>
              {channelName(t, channel)}
            </option>
          ))}
        </select>
      </label>
      <label className="calendar-check">
        <input
          type="checkbox"
          checked={filters.cancelled}
          onChange={(event) => onChange({ ...filters, cancelled: event.target.checked })}
        />
        <span>{t("showCancelled")}</span>
      </label>
    </>
  );
}

/** The phone's «Filtros» sheet (spec 036a FR-013): filters apply as they change; «Listo» closes. */
export function FiltersSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const t = useTranslations("calendar");
  const titleId = useId();
  return (
    <Modal titleId={titleId} className="sheet" onClose={onClose}>
      <h2 id={titleId} tabIndex={-1}>
        {t("filters")}
      </h2>
      <div className="calendar-sheet-filters">{children}</div>
      <button type="button" className="button button-primary" onClick={onClose}>
        {t("done")}
      </button>
    </Modal>
  );
}
