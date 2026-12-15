"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMeContext } from "@/lib/me-context";
import { sectionForAnchor, sectionPath } from "@/lib/settings-sections";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { PageHeader } from "../shell/page-header";
import { SettingsList } from "./settings-list";

/**
 * «Ajustes» (spec 036a US3): a short list of sections, each opening its own page. Old links to
 * the cards of spec 032c (/settings#asistente, #plan, #equipo) open the matching page. A
 * workspace waiting for deletion says so, with a link to «Espacio de trabajo» in Cuenta.
 */
export function SettingsIndex({ locale }: { locale: string }) {
  const t = useTranslations("settings");
  const router = useRouter();
  const context = useMeContext();
  const workspace = useWorkspace();
  const me = context?.me ?? null;

  useEffect(() => {
    const section = sectionForAnchor(window.location.hash);
    if (section) router.replace(sectionPath(locale, section));
  }, [locale, router]);

  const pending =
    workspace !== null &&
    me?.memberships.find((membership) => membership.workspaceId === workspace.workspaceId)
      ?.status === "pending_deletion";

  return (
    <main className="page-narrow">
      <PageHeader title={t("title")} help={t("help")} />
      {pending ? (
        <p className="alert alert-warning">
          {t("pending")}{" "}
          <Link href={`/${locale}/settings/account#espacio`}>{t("pendingLink")}</Link>
        </p>
      ) : null}
      {me ? <SettingsList locale={locale} /> : <LoadingSkeleton label={t("loading")} />}
    </main>
  );
}
