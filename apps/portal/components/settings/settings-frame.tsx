"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { SettingsSection } from "@/lib/settings-sections";
import { SettingsList } from "./settings-list";

/** A section of «Ajustes» with the list of sections beside it from 1024 px (spec 036a FR-018). */
export function SettingsFrame({
  locale,
  current,
  children,
}: {
  locale: string;
  current: SettingsSection;
  children: ReactNode;
}) {
  const t = useTranslations("settings");
  return (
    <div className="settings-frame">
      <nav className="settings-sidebar" aria-label={t("sections")}>
        <SettingsList locale={locale} current={current} compact />
      </nav>
      <div className="settings-main">{children}</div>
    </div>
  );
}
