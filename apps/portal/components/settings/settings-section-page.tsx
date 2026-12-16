"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { useMeContext } from "@/lib/me-context";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { PageHeader } from "../shell/page-header";
import { AssistantSettingsCard } from "./assistant-settings-card";
import { PlanCard } from "./plan-card";
import { TeamCard } from "./team-card";

/**
 * Asistente, Plan or Equipo on its own page (spec 036a FR-017). An invitado reads Asistente and
 * has no Plan or Equipo, as before.
 */
export function SettingsSectionPage({
  locale,
  section,
}: {
  locale: string;
  section: "assistant" | "plan" | "members";
}) {
  const t = useTranslations("settings");
  const context = useMeContext();
  const workspace = useWorkspace();
  const me = context?.me ?? null;
  const titleId = useId();
  const allowed = workspace !== null && (section === "assistant" || workspace.canManage);
  return (
    <>
      <PageHeader
        back={{ href: `/${locale}/settings`, label: t("back") }}
        title={t(`rows.${section}.title`)}
        titleId={titleId}
      />
      {!me ? (
        <LoadingSkeleton label={t("loading")} />
      ) : !allowed || !workspace ? (
        <p className="muted">{t("unavailable")}</p>
      ) : (
        // Keyed by workspace: switching starts the section afresh, with no data from the last one.
        // The page's title names it.
        <section key={workspace.workspaceId} aria-labelledby={titleId}>
          {section === "assistant" ? (
            <AssistantSettingsCard locale={locale} workspace={workspace} />
          ) : section === "plan" ? (
            <PlanCard locale={locale} workspace={workspace} />
          ) : (
            <TeamCard locale={locale} workspace={workspace} userId={me.user.id} />
          )}
        </section>
      )}
    </>
  );
}
