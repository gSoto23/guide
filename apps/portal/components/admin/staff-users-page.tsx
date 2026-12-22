"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { bag, house, Icon, info, lock, person, plus, shield } from "@guidesk/ui";
import type { StaffAdministrator, StaffInvitationView, StaffUsers } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { isEmail } from "@/lib/email";
import { problemOf } from "@/lib/properties-api";
import { Avatar } from "../avatar";
import { ConfirmProvider, useConfirm } from "../confirm-dialog";
import { Modal } from "../modal";
import { PageHeader } from "../shell/page-header";
import { useAdminAccessCheck, useAdminWrite } from "./admin-actions";

const KNOWN_ERRORS = [
  "already_admin",
  "already_invited",
  "validation_failed",
  "master_required",
  "master_protected",
  "rate_limited",
  "not_found",
] as const;

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" });

/**
 * «Usuarios» (spec 039, design D1, mockups 09 to 11): the administrators and the pending
 * invitations. Every administrator reads it; only the master sees «Agregar administrador» and
 * «Quitar acceso», and each change asks for the passkey again, saying what it's for. The others
 * read who the master is. Last sign-in is left out: it isn't stored.
 */
export function StaffUsersPage({ locale }: { locale: string }) {
  return (
    <ConfirmProvider>
      <StaffUsersView locale={locale} />
    </ConfirmProvider>
  );
}

type Status = { kind: "success" | "error"; text: string } | null;

function StaffUsersView({ locale }: { locale: string }) {
  const t = useTranslations("admin.users");
  const write = useAdminWrite();
  const confirm = useConfirm();
  const checkAccess = useAdminAccessCheck();
  const [users, setUsers] = useState<StaffUsers | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState<{ email: string; error: string | null } | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    try {
      setUsers(await apiFetch<StaffUsers>("/api/v1/admin/users"));
      setFailed(false);
    } catch (caught) {
      setFailed(true);
      await checkAccess(caught);
    }
  }, [checkAccess]);

  useEffect(() => {
    void load();
  }, [load]);

  const errorText = (caught: unknown) => {
    const code = problemOf(caught)?.code;
    const known = KNOWN_ERRORS.find((value) => value === code);
    return t(`errors.${known ?? "internal_error"}`);
  };

  /** One change: true once saved, false when the passkey dialog was cancelled. */
  async function change(action: () => Promise<unknown>, reason: string): Promise<boolean> {
    const saved = await write(async () => {
      await action();
      return true as const;
    }, reason);
    return saved === true;
  }

  async function invite(email: string, reopenOnError: boolean) {
    setStatus(null);
    try {
      const saved = await change(
        () => apiFetch("/api/v1/admin/users", { method: "POST", body: { email } }),
        t("stepUp.add", { email }),
      );
      if (!saved) return;
      setStatus({ kind: "success", text: t("done.invited", { email }) });
      await load();
    } catch (caught) {
      if (reopenOnError) setAdding({ email, error: errorText(caught) });
      else setStatus({ kind: "error", text: errorText(caught) });
      if (problemOf(caught)?.code === "not_found") await load();
    }
  }

  async function removeAdmin(admin: StaffAdministrator) {
    const name = admin.name || admin.email;
    const yes = await confirm({
      title: t("removeConfirm.title", { name }),
      body: t("removeConfirm.body"),
      action: t("removeConfirm.action"),
      danger: true,
    });
    if (!yes) return;
    await act(
      () =>
        apiFetch(`/api/v1/admin/users/${encodeURIComponent(admin.userId)}`, { method: "DELETE" }),
      t("stepUp.remove", { name }),
      t("done.removed", { name }),
    );
  }

  async function removeInvitation(invitation: StaffInvitationView) {
    const { email } = invitation;
    const yes = await confirm({
      title: t("removeInvitationConfirm.title", { email }),
      body: t("removeInvitationConfirm.body"),
      action: t("removeInvitationConfirm.action"),
      danger: true,
    });
    if (!yes) return;
    await act(
      () => apiFetch(`/api/v1/admin/users/invitations/${invitation.id}`, { method: "DELETE" }),
      t("stepUp.removeInvitation", { email }),
      t("done.invitationRemoved", { email }),
    );
  }

  async function act(action: () => Promise<unknown>, reason: string, done: string) {
    setStatus(null);
    try {
      if (!(await change(action, reason))) return;
      setStatus({ kind: "success", text: done });
      await load();
    } catch (caught) {
      setStatus({ kind: "error", text: errorText(caught) });
      if (problemOf(caught)?.code === "not_found") await load();
    }
  }

  const manage = users?.canManage === true;

  return (
    <section aria-labelledby="staff-users-title" className="staff-users">
      <PageHeader
        title={t("title")}
        titleId="staff-users-title"
        help={t("help")}
        action={
          manage ? (
            <button
              ref={addButton}
              type="button"
              className="button button-primary"
              onClick={() => {
                setStatus(null);
                setAdding({ email: "", error: null });
              }}
            >
              <Icon data={plus} size={18} />
              {t("add")}
            </button>
          ) : null
        }
      />
      {users && !manage && users.masterName ? (
        <p className="staff-note">
          <Icon data={info} size={18} />
          {t("onlyMaster", { name: users.masterName })}
        </p>
      ) : null}
      <p
        role="status"
        className={
          status
            ? status.kind === "success"
              ? "alert alert-success"
              : "alert alert-error"
            : "visually-hidden"
        }
      >
        {status?.text}
      </p>
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!users && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {users ? (
        <StaffList
          users={users}
          locale={locale}
          onRemoveAdmin={(admin) => void removeAdmin(admin)}
          onRemoveInvitation={(invitation) => void removeInvitation(invitation)}
          onInviteAgain={(email) => void invite(email, false)}
        />
      ) : null}
      <RolesCard />
      {adding ? (
        <AddDialog
          initial={adding}
          onCancel={() => {
            setAdding(null);
            addButton.current?.focus();
          }}
          onContinue={(email) => {
            // Step 1 closes before step 2, the passkey, opens (mockup 10).
            setAdding(null);
            void invite(email, true);
          }}
        />
      ) : null}
    </section>
  );
}

/**
 * The administrators, then the invitations: who added each one and, for the master only, the
 * buttons. Rendered on its own so the tests can check what each administrator sees.
 */
export function StaffList({
  users,
  locale,
  onRemoveAdmin,
  onRemoveInvitation,
  onInviteAgain,
}: {
  users: StaffUsers;
  locale: string;
  onRemoveAdmin: (admin: StaffAdministrator) => void;
  onRemoveInvitation: (invitation: StaffInvitationView) => void;
  onInviteAgain: (email: string) => void;
}) {
  const t = useTranslations("admin.users");
  const manage = users.canManage;
  const today = DAY.format(new Date());
  const dayText = (iso: string) => {
    const date = new Date(iso);
    if (DAY.format(date) === today) return t("today");
    return new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      timeZone: "America/Costa_Rica",
    }).format(date);
  };
  return (
    <div className="card staff-card">
      <div className="staff-head" aria-hidden="true">
        <span>{t("columns.person")}</span>
        <span>{t("columns.addedBy")}</span>
      </div>
      <ul className="staff-list">
        {users.administrators.map((admin) => (
          <li key={admin.userId} className="staff-row">
            <Avatar name={admin.name} email={admin.email} size={40} />
            <div className="staff-person">
              <span className="staff-name">
                <span className="truncate-name">{admin.name || admin.email}</span>
                {admin.master ? <span className="badge badge-success">{t("master")}</span> : null}
              </span>
              {admin.name ? <span className="staff-email">{admin.email}</span> : null}
            </div>
            <p className="staff-added">
              <span className="visually-hidden">{t("columns.addedBy")}: </span>
              {admin.addedBy && admin.addedAt
                ? t("addedOn", { name: admin.addedBy, date: dayText(admin.addedAt) })
                : admin.master
                  ? t("fromStart")
                  : t("noInviter")}
            </p>
            {manage ? (
              <div className="staff-action">
                {admin.master ? (
                  <span className="staff-locked">
                    <Icon data={lock} size={16} />
                    {t("locked")}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="button staff-remove"
                    aria-label={t("removeLabel", { name: admin.name || admin.email })}
                    onClick={() => onRemoveAdmin(admin)}
                  >
                    {t("remove")}
                  </button>
                )}
              </div>
            ) : null}
          </li>
        ))}
        {users.invitations.map((invitation) => (
          <li key={invitation.id} className="staff-row">
            <Avatar name={null} email={invitation.email} size={40} />
            <div className="staff-person">
              <span className="staff-name">
                <span className="truncate-name">{invitation.email}</span>
                <span
                  className={invitation.expired ? "badge badge-neutral" : "badge badge-waiting"}
                >
                  {invitation.expired ? t("expired") : t("pending")}
                </span>
              </span>
              <span className="staff-email">
                {invitation.expired ? t("expiredHint") : t("pendingHint")}
              </span>
            </div>
            <p className="staff-added">
              <span className="visually-hidden">{t("columns.addedBy")}: </span>
              {invitation.invitedBy
                ? t("addedOn", {
                    name: invitation.invitedBy,
                    date: dayText(invitation.invitedAt),
                  })
                : dayText(invitation.invitedAt)}
            </p>
            {manage ? (
              <div className="staff-action">
                {invitation.expired ? (
                  <button
                    type="button"
                    className="button button-secondary"
                    aria-label={t("inviteAgainLabel", { email: invitation.email })}
                    onClick={() => onInviteAgain(invitation.email)}
                  >
                    {t("inviteAgain")}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="button staff-remove"
                  aria-label={t("removeLabel", { name: invitation.email })}
                  onClick={() => onRemoveInvitation(invitation)}
                >
                  {t("remove")}
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AddDialog({
  initial,
  onCancel,
  onContinue,
}: {
  initial: { email: string; error: string | null };
  onCancel: () => void;
  onContinue: (email: string) => void;
}) {
  const t = useTranslations("admin.users");
  const common = useTranslations("common");
  const fieldId = useId();
  const [email, setEmail] = useState(initial.email);
  const [error, setError] = useState(initial.error);

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = email.trim().toLowerCase();
    if (!isEmail(value) || value.length > 254) {
      setError(t("errors.validation_failed"));
      return;
    }
    onContinue(value);
  }

  return (
    <Modal titleId="staff-add-title" onClose={onCancel}>
      <h2 id="staff-add-title" tabIndex={-1}>
        {t("dialog.title")}
      </h2>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor={fieldId}>{t("dialog.email")}</label>
          <input
            id={fieldId}
            type="email"
            inputMode="email"
            autoComplete="off"
            maxLength={254}
            required
            value={email}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${fieldId}-hint`}
            onChange={(event) => setEmail(event.target.value)}
          />
          <span className="muted" id={`${fieldId}-hint`}>
            {t("dialog.hint")}
          </span>
        </div>
        {error ? (
          <p className="alert alert-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="actions">
          <button type="submit" className="button button-primary">
            {t("dialog.continue")}
          </button>
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {common("cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** «Quién crea cada usuario»: who creates each kind of account, so nobody looks for it here. */
function RolesCard() {
  const t = useTranslations("admin.users.roles");
  const roles = [
    { key: "staff", icon: shield },
    { key: "business", icon: bag },
    { key: "host", icon: house },
    { key: "guest", icon: person },
  ] as const;
  return (
    <section className="card staff-roles" aria-labelledby="staff-roles-title">
      <h2 id="staff-roles-title">{t("title")}</h2>
      <ul>
        {roles.map((role) => (
          <li key={role.key}>
            <Icon data={role.icon} size={22} />
            <h3>{t(`${role.key}.title`)}</h3>
            <p>{t(`${role.key}.body`)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
