"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";

/** Spec 031b FR-021, FR-022: the label on a demo network row. */
export function DemoBadge() {
  const t = useTranslations("admin.demo");
  return <span className="badge">{t("label")}</span>;
}

/** «Incluir demo» (spec 031b FR-021): lists the demo rows too; the totals never count them. */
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
        {t("totals")}
      </p>
    </div>
  );
}
