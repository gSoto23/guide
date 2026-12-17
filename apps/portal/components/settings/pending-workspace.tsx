"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { Workspace } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { useMeContext } from "@/lib/me-context";
import { errorKey, useStepUp } from "@/lib/use-step-up";
import { LoadingSkeleton } from "../loading-skeleton";

const KNOWN = ["gone", "rate_limited", "mfa_enrollment_required"] as const;

/** The notice of a workspace that is going to be deleted: until when, and the way back (FR-027). */
export function PendingWorkspaceCard({
  locale,
  workspace,
  onRestored,
}: {
  locale: string;
  workspace: Workspace;
  onRestored?: (workspace: Workspace) => void;
}) {
  const t = useTranslations("settings.workspace");
  const errors = useTranslations("errors");
  const context = useMeContext();
  const { run, dialog } = useStepUp();
  const [error, setError] = useState<string | null>(null);

  async function restore() {
    setError(null);
    try {
      const restored = await run(() =>
        apiFetch<Workspace>(`/api/v1/workspaces/${workspace.id}/restore`, { method: "POST" }),
      );
      if (!restored) return;
      onRestored?.(restored);
      await context?.refresh();
    } catch (cause) {
      setError(errors(errorKey(cause, KNOWN)));
    }
  }

  return (
    <section className="card danger-zone" aria-labelledby="pending-title">
      <h2 id="pending-title">{t("pendingTitle")}</h2>
      <p>
        {workspace.purgeAfter
          ? t("pendingBody", {
              date: new Date(workspace.purgeAfter).toLocaleDateString(locale, {
                dateStyle: "long",
              }),
            })
          : null}
      </p>
      {error ? (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="button" className="button button-primary" onClick={() => void restore()}>
        {t("restore")}
      </button>
      {dialog}
    </section>
  );
}

/**
 * The same notice where a page of the workspace can't load while it waits for deletion (spec 038
 * FR-055): Inicio and the workspace's sections of «Ajustes». Only its owner still has it.
 */
export function PendingWorkspace({ locale, workspaceId }: { locale: string; workspaceId: string }) {
  const t = useTranslations("settings");
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<Workspace>(`/api/v1/workspaces/${workspaceId}`, { signal: controller.signal }).then(
      setWorkspace,
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [workspaceId]);

  if (workspace) return <PendingWorkspaceCard locale={locale} workspace={workspace} />;
  // Even when the date can't load, the page says what happens to the workspace.
  return failed ? (
    <p className="alert alert-warning" role="alert">
      {t("pending")}
    </p>
  ) : (
    <LoadingSkeleton label={t("loading")} />
  );
}
