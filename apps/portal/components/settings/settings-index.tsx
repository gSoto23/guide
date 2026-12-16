"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMeContext } from "@/lib/me-context";
import { sectionForAnchor, sectionPath, settingsSections } from "@/lib/settings-sections";
import { useWide } from "@/lib/use-wide";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { PageHeader } from "../shell/page-header";
import { SettingsFrame } from "./settings-frame";
import { SettingsList } from "./settings-list";

/**
 * «Ajustes» (spec 036a US3; founder 2026-12-16): on a phone, the list of sections in two groups;
 * from 1024 px, the first section with the list beside it. Old links to the cards of spec 032c
 * (/settings#asistente, #plan, #equipo) open the matching page. A workspace waiting for deletion
 * says so, with a link to its section.
 */
export function SettingsIndex({ locale }: { locale: string }) {
  const t = useTranslations("settings");
  const router = useRouter();
  const me = useMeContext()?.me ?? null;
  const workspace = useWorkspace();
  const wide = useWide();

  useEffect(() => {
    const section = sectionForAnchor(window.location.hash);
    if (section) router.replace(sectionPath(locale, section));
  }, [locale, router]);

  const pending =
    workspace !== null &&
    me?.memberships.find((membership) => membership.workspaceId === workspace.workspaceId)
      ?.status === "pending_deletion";
  const notice = pending ? (
    <p className="alert alert-warning">
      {t("pending")} <Link href={sectionPath(locale, "workspace")}>{t("pendingLink")}</Link>
    </p>
  ) : null;
  const first = settingsSections(workspace)[0];

  if (!me) {
    // The server can't tell the width: from 1024 px the styles leave the title's place empty, so
    // the page doesn't say «Ajustes» for a moment and then change to the section's title.
    return (
      <main>
        <div className="settings-frame settings-loading">
          <div className="settings-sidebar" />
          <div className="settings-main">
            <PageHeader title={t("title")} />
            <LoadingSkeleton label={t("loading")} />
          </div>
        </div>
      </main>
    );
  }
  return (
    <main>
      {notice}
      {wide && first ? (
        <SettingsFrame locale={locale} current={first} />
      ) : (
        <>
          <PageHeader title={t("title")} />
          <SettingsList locale={locale} />
        </>
      )}
    </main>
  );
}
