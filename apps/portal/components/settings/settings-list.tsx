"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMeContext } from "@/lib/me-context";
import { sectionPath, settingsSections, type SettingsSection } from "@/lib/settings-sections";
import { useWorkspace } from "@/lib/use-workspace";

/**
 * The sections of «Ajustes» (spec 036a FR-016, FR-018): rows with a description on /settings, and
 * a compact list beside a section's page on a desktop, the current one marked.
 */
export function SettingsList({
  locale,
  current,
  compact = false,
}: {
  locale: string;
  current?: SettingsSection;
  compact?: boolean;
}) {
  const t = useTranslations("settings.rows");
  const context = useMeContext();
  const workspace = useWorkspace();
  if (!context?.me) return null;
  return (
    <ul className={compact ? "settings-rows settings-rows-compact" : "settings-rows"}>
      {settingsSections(workspace).map((key) => (
        <li key={key}>
          <Link
            className="settings-row"
            href={sectionPath(locale, key)}
            aria-current={key === current ? "page" : undefined}
          >
            <span>
              <strong>{t(`${key}.title`)}</strong>
              {compact ? null : <span className="muted">{t(`${key}.body`)}</span>}
            </span>
            {compact ? null : <span aria-hidden="true">›</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
