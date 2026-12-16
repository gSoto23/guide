"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { SettingsSection } from "@/lib/settings-sections";
import { SettingsList } from "./settings-list";
import { SettingsSectionPage } from "./settings-section-page";

/**
 * A section of «Ajustes» with the list of sections beside it from 1024 px (spec 036a FR-018).
 * `children` replace the section on a page inside it, such as the security log.
 */
export function SettingsFrame({
  locale,
  current,
  children,
}: {
  locale: string;
  current: SettingsSection;
  children?: ReactNode;
}) {
  const t = useTranslations("settings");
  return (
    <div className="settings-frame">
      <nav className="settings-sidebar" aria-label={t("sections")}>
        <SettingsList locale={locale} current={current} compact />
      </nav>
      <div className="settings-main">
        {children ?? <SettingsSectionPage locale={locale} section={current} />}
      </div>
    </div>
  );
}
