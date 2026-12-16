"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type {
  HostEarnings,
  MemberList,
  Workspace,
  WorkspaceDeletionResponse,
} from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { useMeContext } from "@/lib/me-context";
import { formatColones } from "@/lib/provider/format";
import { errorKey, useStepUp } from "@/lib/use-step-up";
import type { CurrentWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { SectionHeader, sectionTitleId } from "./section-header";
import { SectionMessage, type SectionNotice } from "./section-message";
import { EditorRow, MoreRow, SettingGroup, SettingRow, SettingRows } from "./setting-rows";

const KNOWN = [
  "forbidden",
  "not_found",
  "gone",
  "validation_failed",
  "rate_limited",
  "mfa_enrollment_required",
  "owner_must_transfer",
  "target_not_admin",
  "target_mfa_required",
  "workspace_pending_deletion",
] as const;

/**
 * «Espacio de trabajo» in Ajustes (FR-026, FR-027, T099; its own section since 2026-12-16): rename,
 * transfer, leave, and at the end delete or restore, each with its step-up and warnings. An invitado
 * only leaves. The first «Cuenta» links (/settings/account#espacio) land here.
 */
export function WorkspaceSettings({
  locale,
  workspace: { workspaceId },
}: {
  locale: string;
  workspace: CurrentWorkspace;
}) {
  const t = useTranslations("settings.workspace");
  const rows = useTranslations("settings.edit");
  const common = useTranslations("common");
  const errors = useTranslations("errors");
  const context = useMeContext();
  const { run, dialog } = useStepUp();

  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [editing, setEditing] = useState<"name" | "transfer" | "delete" | null>(null);
  const [admins, setAdmins] = useState<MemberList["members"]>([]);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [confirmName, setConfirmName] = useState("");
  // Spec 031 E2 (FR-041): the share still unpaid, which deleting the workspace forfeits.
  const [unpaidCrc, setUnpaidCrc] = useState(0);
  const [message, setMessage] = useState<SectionNotice | null>(null);

  useEffect(() => {
    let cancelled = false;
    const failed = () => {
      if (!cancelled) setMessage({ kind: "error", text: errors("internal_error") });
    };
    void apiFetch<Workspace>(`/api/v1/workspaces/${workspaceId}`).then((ws) => {
      if (cancelled) return;
      setWorkspace(ws);
      setName(ws.name);
      if (ws.role === "owner" && ws.status === "active") {
        void apiFetch<MemberList>(`/api/v1/workspaces/${workspaceId}/members`).then((list) => {
          if (!cancelled) setAdmins(list.members.filter((m) => m.role === "admin"));
        });
        void apiFetch<HostEarnings>(`/api/v1/workspaces/${workspaceId}/earnings`).then(
          (earnings) => {
            if (!cancelled) setUnpaidCrc(earnings.unpaidCrc);
          },
          () => undefined,
        );
      }
    }, failed);
    return () => {
      cancelled = true;
    };
  }, [workspaceId, errors]);

  const header = <SectionHeader locale={locale} section="workspace" />;
  if (!workspace) {
    return (
      <>
        {header}
        <SectionMessage message={message} />
        {message ? null : <LoadingSkeleton label={t("loading")} />}
      </>
    );
  }
  const base = `/api/v1/workspaces/${workspaceId}`;
  const isOwner = workspace.role === "owner";
  const canEdit = workspace.role !== "agent";
  const dateOf = (iso: string) => new Date(iso).toLocaleDateString(locale);

  async function attempt(action: () => Promise<void>) {
    setMessage(null);
    try {
      await action();
    } catch (error) {
      setMessage({ kind: "error", text: errors(errorKey(error, KNOWN)) });
    }
  }

  const rename = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      const updated = await apiFetch<Workspace>(base, { method: "PATCH", body: { name } });
      setWorkspace(updated);
      await context?.refresh();
      setEditing(null);
      setMessage({ kind: "success", text: t("saved") });
    });
  };

  const transfer = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      const updated = await run(() =>
        apiFetch<Workspace>(`${base}/ownership-transfer`, {
          method: "POST",
          body: { membershipId: target },
        }),
      );
      if (!updated) return;
      setWorkspace(updated);
      await context?.refresh();
      setEditing(null);
      setMessage({ kind: "success", text: t("transferred") });
    });
  };

  const leave = () =>
    void attempt(async () => {
      await apiFetch(`${base}/leave`, { method: "POST" });
      await context?.refresh();
      window.location.assign(`/${locale}/start`);
    });

  const remove = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      const result = await run(() =>
        apiFetch<WorkspaceDeletionResponse>(base, { method: "DELETE", body: { confirmName } }),
      );
      if (!result) return;
      setWorkspace({ ...workspace, status: "pending_deletion", purgeAfter: result.purgeAfter });
      setConfirmName("");
      setEditing(null);
      setMessage({ kind: "info", text: t("deleted", { date: dateOf(result.purgeAfter) }) });
    });
  };

  const restore = () =>
    void attempt(async () => {
      const restored = await run(() => apiFetch<Workspace>(`${base}/restore`, { method: "POST" }));
      if (!restored) return;
      setWorkspace(restored);
      await context?.refresh();
      setMessage({ kind: "success", text: t("restored") });
    });

  const open = (row: "name" | "transfer") => {
    setMessage(null);
    setName(workspace.name);
    setEditing(row);
  };
  const cancel = (
    <button type="button" className="button button-secondary" onClick={() => setEditing(null)}>
      {common("cancel")}
    </button>
  );

  if (workspace.status === "pending_deletion") {
    return (
      <>
        {header}
        <SectionMessage message={message} />
        <section className="card danger-zone" aria-labelledby="pending-title">
          <h2 id="pending-title">{t("pendingTitle")}</h2>
          <p>
            {t("pendingBody", { date: workspace.purgeAfter ? dateOf(workspace.purgeAfter) : "—" })}
          </p>
          <button type="button" className="button button-primary" onClick={restore}>
            {t("restore")}
          </button>
        </section>
        {dialog}
      </>
    );
  }

  return (
    <>
      {header}
      <SectionMessage message={message} />
      <SettingRows labelledBy={sectionTitleId("workspace")}>
        {canEdit ? (
          <EditorRow
            title={t("nameLabel")}
            value={workspace.name}
            action={rows("change")}
            open={editing === "name"}
            onOpen={() => open("name")}
          >
            <form onSubmit={rename} noValidate>
              <label htmlFor="workspace-name">{t("newName")}</label>
              <input
                id="workspace-name"
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <div className="actions">
                <button type="submit" className="button button-primary" disabled={!name.trim()}>
                  {common("save")}
                </button>
                {cancel}
              </div>
            </form>
          </EditorRow>
        ) : (
          <SettingRow title={t("nameLabel")} value={workspace.name} />
        )}

        {isOwner ? (
          admins.length === 0 ? (
            <SettingRow
              title={t("transferTitle")}
              value={`${t("transferBody")} ${t("transferNone")}`}
            />
          ) : (
            <EditorRow
              title={t("transferTitle")}
              value={t("transferBody")}
              action={t("transfer")}
              open={editing === "transfer"}
              onOpen={() => open("transfer")}
            >
              <form onSubmit={transfer} noValidate>
                <label htmlFor="transfer-target">{t("transferLabel")}</label>
                <select
                  id="transfer-target"
                  value={target}
                  onChange={(event) => setTarget(event.target.value)}
                >
                  <option value="" />
                  {admins.map((admin) => (
                    <option key={admin.membershipId} value={admin.membershipId}>
                      {admin.name ? `${admin.name} · ${admin.email}` : admin.email}
                    </option>
                  ))}
                </select>
                <div className="actions">
                  <button type="submit" className="button button-primary" disabled={!target}>
                    {t("transfer")}
                  </button>
                  {cancel}
                </div>
              </form>
            </EditorRow>
          )
        ) : null}

        <SettingRow
          title={t("leaveTitle")}
          value={isOwner ? t("leaveOwner") : t("leaveBody")}
          action={
            <button
              type="button"
              className="button button-secondary"
              disabled={isOwner}
              onClick={leave}
            >
              {t("leave")}
            </button>
          }
        />
      </SettingRows>
      {canEdit ? null : <p className="setting-note">{t("readOnly")}</p>}

      {isOwner ? (
        <SettingGroup title={t("closeTitle")}>
          <MoreRow
            danger
            title={t("deleteTitle")}
            value={t("deleteHint")}
            expanded={editing === "delete"}
            onClick={() => setEditing((current) => (current === "delete" ? null : "delete"))}
          >
            <p>{t("deleteBody")}</p>
            {unpaidCrc > 0 ? (
              <p className="alert alert-warning">
                {t("deleteUnpaid", { amount: formatColones(locale, unpaidCrc) })}
              </p>
            ) : null}
            <form onSubmit={remove} noValidate>
              <label htmlFor="confirm-name">{t("deleteLabel")}</label>
              <input
                id="confirm-name"
                autoComplete="off"
                value={confirmName}
                onChange={(event) => setConfirmName(event.target.value)}
              />
              <button
                type="submit"
                className="button button-danger"
                disabled={confirmName.trim() !== workspace.name}
              >
                {t("delete")}
              </button>
            </form>
          </MoreRow>
        </SettingGroup>
      ) : null}
      {dialog}
    </>
  );
}
