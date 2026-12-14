"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useHashTarget } from "@/lib/use-hash-target";
import { useMeContext } from "@/lib/me-context";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { PageHeader } from "../shell/page-header";
import { AssistantSettingsCard } from "./assistant-settings-card";
import { PlanCard } from "./plan-card";
import { TeamCard } from "./team-card";

/**
 * «Ajustes» (spec 032c US2, H14): one page with the cards Asistente, Plan and Equipo, two columns
 * on a desktop and stacked on a phone, then the rows «Cuenta ›» and «Seguridad ›». An invitado
 * reads the Asistente card and sees no Plan or Equipo. A workspace waiting for deletion says so,
 * with a link to «Espacio de trabajo» in Cuenta, where it is restored.
 */
export function SettingsView({ locale }: { locale: string }) {
  const t = useTranslations("settings");
  const context = useMeContext();
  const workspace = useWorkspace();
  const me = context?.me ?? null;
  useHashTarget(Boolean(me && workspace));
  if (!me) return <LoadingSkeleton label={t("loading")} />;
  // Someone who left every workspace still reaches Cuenta and Seguridad.
  const pending =
    workspace !== null &&
    me.memberships.find((membership) => membership.workspaceId === workspace.workspaceId)
      ?.status === "pending_deletion";
  const rows = [
    { key: "account", href: `/${locale}/settings/account` },
    { key: "security", href: `/${locale}/settings/security` },
  ] as const;

  return (
    <main className="page-wide">
      <PageHeader title={t("title")} help={t("help")} />
      {pending ? (
        <p className="alert alert-warning">
          {t("pending")}{" "}
          <Link href={`/${locale}/settings/account#espacio`}>{t("pendingLink")}</Link>
        </p>
      ) : null}
      {workspace ? (
        // Keyed by workspace: switching starts every card afresh, with no data from the last one.
        <div
          key={workspace.workspaceId}
          className={`settings-cards${workspace.canManage ? "" : " settings-cards-single"}`}
        >
          <AssistantSettingsCard locale={locale} workspace={workspace} />
          {workspace.canManage ? (
            <>
              <PlanCard locale={locale} workspace={workspace} />
              <TeamCard locale={locale} workspace={workspace} userId={me.user.id} />
            </>
          ) : null}
        </div>
      ) : null}
      <ul className="settings-rows">
        {rows.map((row) => (
          <li key={row.key}>
            <Link className="settings-row" href={row.href}>
              <span>
                <strong>{t(`rows.${row.key}.title`)}</strong>
                <span className="muted">{t(`rows.${row.key}.body`)}</span>
              </span>
              <span aria-hidden="true">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
