"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { Workspace } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";

/**
 * A new workspace by name (FR-023): the API makes the person its owner and switches to it. The
 * switcher and the empty state of an account with no workspace (spec 041 FR-013) share it; the
 * empty state passes `onCancel`, which adds «Cancelar» beside «Crear» to go back to its buttons.
 */
export function CreateWorkspaceForm({
  onCreated,
  onCancel,
  autoFocus = false,
}: {
  onCreated: () => Promise<void>;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const t = useTranslations("workspace");
  const common = useTranslations("common");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch<Workspace>("/api/v1/workspaces", { method: "POST", body: { name } });
      await onCreated();
      setName("");
    } catch {
      setError(t("createFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={create} noValidate className="create-workspace">
      <label htmlFor="new-workspace">{t("nameLabel")}</label>
      <input
        id="new-workspace"
        maxLength={80}
        value={name}
        autoFocus={autoFocus}
        onChange={(event) => setName(event.target.value)}
      />
      {onCancel ? (
        <div className="create-workspace-actions">
          <CreateButton busy={busy} name={name} />
          <button
            type="button"
            className="button button-secondary"
            disabled={busy}
            onClick={onCancel}
          >
            {common("cancel")}
          </button>
        </div>
      ) : (
        <CreateButton busy={busy} name={name} />
      )}
      {error ? (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}

function CreateButton({ busy, name }: { busy: boolean; name: string }) {
  const t = useTranslations("workspace");
  return (
    <button
      type="submit"
      className="button button-primary"
      disabled={busy || name.trim().length === 0}
    >
      {busy ? t("creating") : t("createSubmit")}
    </button>
  );
}
