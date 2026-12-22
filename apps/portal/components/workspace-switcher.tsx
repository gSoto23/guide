"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { MeResponse } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { CreateWorkspaceForm } from "./create-workspace-form";

/**
 * Workspace switcher (FR-022, T085): the current workspace is always visible, and switching takes
 * two taps (open, pick). Creating a workspace switches to it (FR-023).
 */
export function WorkspaceSwitcher({
  me,
  onChanged,
}: {
  me: MeResponse;
  onChanged: () => Promise<void>;
}) {
  const t = useTranslations("workspace");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current =
    me.memberships.find((m) => m.workspaceId === me.lastWorkspaceId) ?? me.memberships[0];

  async function choose(workspaceId: string) {
    setError(null);
    if (workspaceId === current?.workspaceId) {
      setOpen(false);
      return;
    }
    setBusy(true);
    try {
      await apiFetch("/api/v1/me/current-workspace", { method: "PUT", body: { workspaceId } });
      await onChanged();
      // Spec 042 FR-008: pages kept by the router were drawn for the other workspace.
      router.refresh();
      setOpen(false);
    } catch {
      setError(t("switchFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function created() {
    await onChanged();
    router.refresh();
    setCreating(false);
    setOpen(false);
  }

  return (
    <div className="switcher">
      <button
        type="button"
        className="switcher-current"
        aria-expanded={open}
        aria-controls="workspace-list"
        title={current?.workspaceName}
        onClick={() => setOpen((value) => !value)}
      >
        {/* The accessible name starts with the action and includes the visible text (WCAG 2.5.3).
            The name stays on one line (founder decision 2026-11-23); the tooltip and the accessible
            name keep it whole. */}
        <span className="visually-hidden">{t("switchLabel")}: </span>
        <span className="switcher-text">
          <span className="switcher-name truncate-name" data-testid="current-workspace">
            {current?.workspaceName}
          </span>
          {current ? <span className="switcher-role">{t(`roles.${current.role}`)}</span> : null}
        </span>
        <span className="switcher-chevron" aria-hidden="true" />
      </button>
      {open ? (
        <div id="workspace-list" className="switcher-menu card">
          <h2 className="switcher-title">{t("listTitle")}</h2>
          <ul>
            {me.memberships.map((membership) => (
              <li key={membership.workspaceId}>
                <button
                  type="button"
                  className="switcher-option"
                  aria-current={
                    membership.workspaceId === current?.workspaceId ? "true" : undefined
                  }
                  disabled={busy}
                  title={membership.workspaceName}
                  onClick={() => void choose(membership.workspaceId)}
                >
                  <span className="truncate-name">{membership.workspaceName}</span>
                  <span className="switcher-role">
                    {t(`roles.${membership.role}`)}
                    {membership.status === "pending_deletion" ? ` · ${t("pendingDeletion")}` : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {creating ? (
            <CreateWorkspaceForm onCreated={created} />
          ) : (
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setCreating(true)}
            >
              {t("create")}
            </button>
          )}
          {error ? (
            <p className="alert alert-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
