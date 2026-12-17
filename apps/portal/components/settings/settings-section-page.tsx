"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { useTranslations } from "next-intl";
import { useMeContext } from "@/lib/me-context";
import { settingsSections, type SettingsSection } from "@/lib/settings-sections";
import { useWorkspace, type CurrentWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { PendingWorkspace } from "./pending-workspace";
import { SectionHeader, sectionTitleId } from "./section-header";

function Loading() {
  return <LoadingSkeleton label={useTranslations("settings")("loading")} />;
}

/** Each section loads on its own, so /settings and every page carry only the one they show. */
const WORKSPACE_SECTIONS: Partial<
  Record<SettingsSection, ComponentType<{ locale: string; workspace: CurrentWorkspace }>>
> = {
  assistant: dynamic(
    () => import("./assistant-settings-card").then((module) => module.AssistantSettingsCard),
    { loading: Loading },
  ),
  contacts: dynamic(() => import("./contacts-settings").then((module) => module.ContactsSettings), {
    loading: Loading,
  }),
  plan: dynamic(() => import("./plan-card").then((module) => module.PlanCard), {
    loading: Loading,
  }),
  members: dynamic(() => import("./team-card").then((module) => module.TeamCard), {
    loading: Loading,
  }),
  workspace: dynamic(
    () => import("./workspace-settings").then((module) => module.WorkspaceSettings),
    { loading: Loading },
  ),
};

const OWN_SECTIONS: Partial<Record<SettingsSection, ComponentType<{ locale: string }>>> = {
  account: dynamic(() => import("./account-settings").then((module) => module.AccountSettings), {
    loading: Loading,
  }),
  security: dynamic(() => import("./security-settings").then((module) => module.SecuritySettings), {
    loading: Loading,
  }),
};

/**
 * One section of «Ajustes» (spec 036a FR-017), its title naming the region. A section the member
 * has no access to says so, as before: an invitado has no Plan or Equipo. While the workspace waits
 * for deletion its sections can't load, so each shows the notice instead (spec 038 FR-055).
 */
export function SettingsSectionPage({
  locale,
  section,
}: {
  locale: string;
  section: SettingsSection;
}) {
  const t = useTranslations("settings");
  const me = useMeContext()?.me ?? null;
  const workspace = useWorkspace();
  const Own = OWN_SECTIONS[section];
  const OfWorkspace = WORKSPACE_SECTIONS[section];
  if (!me || !settingsSections(workspace).includes(section)) {
    return (
      <>
        <SectionHeader locale={locale} section={section} />
        {me ? <p className="muted">{t("unavailable")}</p> : <Loading />}
      </>
    );
  }
  if (workspace?.pendingDeletion && OfWorkspace && section !== "workspace") {
    return (
      <>
        <SectionHeader locale={locale} section={section} />
        <PendingWorkspace locale={locale} workspaceId={workspace.workspaceId} />
      </>
    );
  }
  return (
    // Keyed by workspace: switching starts the section afresh, with no data from the last one.
    <section
      key={workspace?.workspaceId}
      className="settings-section"
      aria-labelledby={sectionTitleId(section)}
    >
      {Own ? <Own locale={locale} /> : null}
      {OfWorkspace && workspace ? <OfWorkspace locale={locale} workspace={workspace} /> : null}
    </section>
  );
}
