"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { SettingsSection } from "@/lib/settings-sections";
import { PageHeader } from "../shell/page-header";

/** The id of a section's title, which names its region. */
export const sectionTitleId = (section: SettingsSection) => `settings-${section}`;

/**
 * The title of a section of «Ajustes» with its main action. «‹ Ajustes» shows on a phone only: from
 * 1024 px the list of sections is beside it (founder 2026-12-16).
 */
export function SectionHeader({
  locale,
  section,
  action,
}: {
  locale: string;
  section: SettingsSection;
  action?: ReactNode;
}) {
  const t = useTranslations("settings");
  return (
    <PageHeader
      back={{ href: `/${locale}/settings`, label: t("back") }}
      title={t(`rows.${section}.title`)}
      titleId={sectionTitleId(section)}
      action={action}
    />
  );
}
