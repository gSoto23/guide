"use client";

import { useId, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { FilterBar } from "../filter-bar";

/** Spec 031b FR-021, FR-022: the label on a demo network row. */
export function DemoBadge() {
  const t = useTranslations("admin.demo");
  return <span className="badge">{t("label")}</span>;
}

/**
 * «Incluir demo» (spec 035 FR-012, decision 5): one rule on every admin page. Unticked, the list
 * and its figures are real only; ticked, both include the demo, so the counts always match the
 * rows shown. Exports, the bank list and «Pagado» never include it (spec 031b).
 */
export function IncludeDemo({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const t = useTranslations("admin.demo");
  const help = useId();
  return (
    <div className="field filter-demo-field">
      <label className="checkbox filter-demo">
        <input
          type="checkbox"
          checked={checked}
          aria-describedby={help}
          onChange={(event) => onChange(event.target.checked)}
        />
        {t("include")}
      </label>
      <p id={help} className="field-hint">
        {t("help")}
      </p>
    </div>
  );
}

/** An admin page's filter bar with «Incluir demo» at its end (spec 035 R4). */
export function AdminFilters({
  includeDemo,
  onIncludeDemo,
  children,
}: {
  includeDemo: boolean;
  onIncludeDemo: (checked: boolean) => void;
  children?: ReactNode;
}) {
  const t = useTranslations("admin.demo");
  return (
    <FilterBar label={t("filters")}>
      {children}
      <IncludeDemo checked={includeDemo} onChange={onIncludeDemo} />
    </FilterBar>
  );
}
