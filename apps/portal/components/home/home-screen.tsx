"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { HomeSummary } from "@guidesk/contracts";
import { useServerRead, type ServerRead } from "@/lib/use-server-read";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { PendingWorkspace } from "../settings/pending-workspace";
import { PageHeader } from "../shell/page-header";
import { HomeView } from "./home-view";

/**
 * Loads Inicio for the current workspace (spec 032a US1); the view is {@link HomeView}. A workspace
 * waiting for deletion shows its notice instead (spec 038 FR-055).
 */
export function HomeScreen({
  locale,
  read = null,
}: {
  locale: string;
  /** The server's first read (spec 042 FR-006). */
  read?: ServerRead<HomeSummary> | null;
}) {
  const t = useTranslations("home");
  const workspace = useWorkspace();
  const server = useServerRead(read, workspace?.workspaceId);
  const [summary, setSummary] = useState<HomeSummary | null>(server.initial);
  const [failed, setFailed] = useState(false);
  const api = workspace?.pendingDeletion ? null : workspace?.api;

  useEffect(() => {
    if (!api) return;
    // The server's read fills the page once; the state takes it even if `initial` missed it.
    const given = server.take();
    if (given) {
      setSummary(given);
      return;
    }
    const controller = new AbortController();
    setFailed(false);
    api
      .get<HomeSummary>(`/home?lang=${locale}`, controller.signal)
      .then(setSummary)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [api, locale, server.take]);

  if (workspace?.pendingDeletion) {
    return (
      <>
        <PageHeader title={t("title")} />
        <PendingWorkspace locale={locale} workspaceId={workspace.workspaceId} />
      </>
    );
  }
  if (failed) {
    return (
      <>
        <h1>{t("title")}</h1>
        <p className="alert alert-error" role="alert">
          {t("loadFailed")}
        </p>
      </>
    );
  }
  if (!summary) return <LoadingSkeleton label={t("loading")} />;
  return <HomeView locale={locale} summary={summary} canManage={workspace?.canManage ?? false} />;
}
