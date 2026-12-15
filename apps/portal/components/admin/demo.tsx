"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";

/** Spec 031b FR-021, FR-022: the label on a demo network row. */
export function DemoBadge() {
  const t = useTranslations("admin.demo");
  return <span className="badge">{t("label")}</span>;
}

/**
 * «Incluir demo» (spec 031b FR-021): lists the demo rows too; in Cobros and Pagos the totals never
 * count them. In Resumen and Compras the figures count them too (spec 033 FR-007): `counted`.
 */
export function IncludeDemo({
  checked,
  onChange,
  counted = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  counted?: boolean;
}) {
  const t = useTranslations("admin.demo");
  const help = useId();
  return (
    <div className="field">
      <label className="checkbox">
        <input
          type="checkbox"
          checked={checked}
          aria-describedby={help}
          onChange={(event) => onChange(event.target.checked)}
        />
        {t("include")}
      </label>
      <p id={help} className="muted">
        {counted ? t("counted") : t("totals")}
      </p>
    </div>
  );
}
