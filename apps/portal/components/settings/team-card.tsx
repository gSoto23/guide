"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { Invitation, InvitationList, MemberList } from "@guidesk/contracts";
import { ApiError, apiFetch } from "@/lib/api";
import { useMeContext } from "@/lib/me-context";
import type { StepUpMethod } from "@/lib/step-up";
import type { CurrentWorkspace } from "@/lib/use-workspace";
import { useStepUp } from "@/lib/use-step-up";
import { Avatar } from "@/components/avatar";
import { useConfirm } from "@/components/confirm-dialog";
import { EmailText } from "@/components/email-text";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { RowMenu } from "@/components/row-menu";
import { StepUpDialog } from "@/components/step-up-dialog";
import { SectionHeader } from "./section-header";
import { SectionMessage, type SectionNotice } from "./section-message";
import { MoreRow, SettingRow, SettingRows } from "./setting-rows";

const KNOWN_ERRORS = new Set([
  "forbidden",
  "mfa_enrollment_required",
  "not_found",
  "gone",
  "validation_failed",
  "rate_limited",
  "already_member",
  "already_invited",
  "idempotency_conflict",
  "workspace_pending_deletion",
]);

/** Days until a moment, for «vence en 5 días»: 7 just after inviting, 1 on the last day. */
function daysUntil(iso: string): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

/**
 * «Equipo» in Ajustes (spec 032c US2; FR-016, FR-018, FR-025 of the first spec; founder
 * 2026-12-16): the people and the pending invitations in one list, each with its role and a «…»
 * menu, «Invitar» with its form and step-up, and what an invitado can't do. Removing someone asks
 * with the app's dialog. Owners and admins only.
 */
export function TeamCard({ locale, workspace }: { locale: string; workspace: CurrentWorkspace }) {
  const t = useTranslations("team");
  const common = useTranslations("common");
  const errors = useTranslations("errors");
  const ask = useConfirm();
  const id = useId();
  const userId = useMeContext()?.me?.user.id;
  const [members, setMembers] = useState<MemberList["members"] | null>(null);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "agent">("agent");
  const [inviting, setInviting] = useState(false);
  const [past, setPast] = useState(false);
  const inviteButton = useRef<HTMLButtonElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<SectionNotice | null>(null);
  const [stepUp, setStepUp] = useState<{ methods: StepUpMethod[]; retry: () => void } | null>(null);
  const base = `/api/v1/workspaces/${workspace.workspaceId}`;
  const memberActions = useStepUp();

  const refresh = useCallback(async () => {
    const [memberList, invitationList] = await Promise.all([
      apiFetch<MemberList>(`${base}/members`),
      apiFetch<InvitationList>(`${base}/invitations`),
    ]);
    setMembers(memberList.members);
    setInvitations(invitationList.invitations);
  }, [base]);

  useEffect(() => {
    refresh().catch(() => setMessage({ kind: "error", text: errors("internal_error") }));
  }, [refresh, errors]);

  // The focus goes to the form with «Invitar», and back to it when the form closes.
  const wasInviting = useRef(false);
  useEffect(() => {
    if (inviting) emailInput.current?.focus();
    else if (wasInviting.current) inviteButton.current?.focus();
    wasInviting.current = inviting;
  }, [inviting]);

  function showError(error: unknown) {
    const code = error instanceof ApiError ? error.problem.code : "internal_error";
    const text = errors(KNOWN_ERRORS.has(code) ? code : "internal_error");
    setMessage({
      kind: "error",
      text:
        code === "mfa_enrollment_required" ? (
          <>
            {text} <Link href={`/${locale}/settings/security`}>{t("securityLink")}</Link>
          </>
        ) : (
          text
        ),
    });
  }

  /** Inviting needs a recent re-authentication: ask for it, then retry once (FR-011). */
  async function sendInvitation(idempotencyKey: string) {
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch<Invitation>(`${base}/invitations`, {
        method: "POST",
        body: { email, role: inviteRole },
        headers: { "idempotency-key": idempotencyKey },
      });
      setMessage({ kind: "info", text: t("sent", { email: email.trim().toLowerCase() }) });
      setEmail("");
      setInviting(false);
      await refresh();
    } catch (error) {
      if (error instanceof ApiError && error.problem.code === "step_up_required") {
        setStepUp({
          methods: (error.problem.methods ?? ["email_otp"]) as StepUpMethod[],
          retry: () => void sendInvitation(idempotencyKey),
        });
      } else {
        showError(error);
      }
    } finally {
      setBusy(false);
    }
  }

  function invite(event: FormEvent) {
    event.preventDefault();
    void sendInvitation(crypto.randomUUID());
  }

  async function act(invitation: Invitation, action: "resend" | "revoke") {
    setMessage(null);
    try {
      if (action === "resend") {
        await apiFetch(`${base}/invitations/${invitation.id}/resend`, { method: "POST" });
      } else {
        await apiFetch(`${base}/invitations/${invitation.id}`, { method: "DELETE" });
      }
      await refresh();
      setMessage({ kind: "info", text: t(action === "resend" ? "resent" : "revoked") });
    } catch (error) {
      showError(error);
    }
  }

  /** Role change and removal need a recent re-authentication (FR-025, FR-011). */
  async function manage(
    member: MemberList["members"][number],
    action: "promote" | "demote" | "remove",
  ) {
    const name = member.name || member.email;
    if (
      action === "remove" &&
      !(await ask({ title: t("removeConfirm", { name }), action: t("remove"), danger: true }))
    ) {
      return;
    }
    setMessage(null);
    try {
      const done = await memberActions.run(() =>
        action === "remove"
          ? apiFetch(`${base}/members/${member.membershipId}`, { method: "DELETE" }).then(
              () => true,
            )
          : apiFetch(`${base}/members/${member.membershipId}`, {
              method: "PATCH",
              body: { role: action === "promote" ? "admin" : "agent" },
            }).then(() => true),
      );
      if (!done) return;
      await refresh();
      setMessage({
        kind: "info",
        text:
          action === "remove"
            ? t("removed", { name })
            : t("roleChanged", {
                name,
                role: t(`roles.${action === "promote" ? "admin" : "agent"}`),
              }),
      });
    } catch (error) {
      showError(error);
    }
  }

  const pending = invitations.filter((invitation) => invitation.status === "pending");
  const others = invitations.filter((invitation) => invitation.status !== "pending");
  const role = (name: MemberList["members"][number]["role"]) => (
    <span className="badge badge-neutral">{t(`roles.${name}`)}</span>
  );

  return (
    <>
      <SectionHeader
        locale={locale}
        section="members"
        action={
          inviting ? null : (
            <button
              ref={inviteButton}
              type="button"
              className="button button-primary"
              onClick={() => {
                setMessage(null);
                setInviting(true);
              }}
            >
              {t("invite")}
            </button>
          )
        }
      />
      <SectionMessage message={message} />

      {inviting ? (
        <form className="card" onSubmit={invite} noValidate aria-labelledby={`${id}-invite`}>
          <h2 id={`${id}-invite`}>{t("inviteTitle")}</h2>
          <label htmlFor={`${id}-email`}>{t("emailLabel")}</label>
          <input
            ref={emailInput}
            id={`${id}-email`}
            type="email"
            inputMode="email"
            autoComplete="off"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <fieldset className="choices">
            <legend>{t("roleLabel")}</legend>
            {(["agent", "admin"] as const).map((option) => (
              <label key={option} className="choice">
                <input
                  type="radio"
                  name="invite-role"
                  value={option}
                  checked={inviteRole === option}
                  onChange={() => setInviteRole(option)}
                />
                <span>
                  <strong>{t(`roles.${option}`)}</strong> — {t(`roleHelp.${option}`)}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="actions">
            <button
              type="submit"
              className="button button-primary"
              disabled={busy || !email.includes("@")}
            >
              {busy ? t("sending") : t("send")}
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setInviting(false)}
            >
              {common("cancel")}
            </button>
          </div>
        </form>
      ) : null}

      {members === null ? (
        message ? null : (
          <LoadingSkeleton label={t("loading")} />
        )
      ) : (
        <SettingRows label={t("listLabel")}>
          {[...members]
            .sort((a, b) => Number(b.userId === userId) - Number(a.userId === userId))
            .map((member) => {
              const self = member.userId === userId;
              const name = member.name || member.email;
              return (
                <SettingRow
                  key={member.membershipId}
                  lead={<Avatar name={member.name} email={member.email} />}
                  title={self ? t("you") : member.name || <EmailText email={member.email} />}
                  value={self || member.name ? <EmailText email={member.email} /> : null}
                  action={
                    <>
                      {role(member.role)}
                      {member.role !== "owner" && !self ? (
                        <RowMenu
                          label={t("more", { name })}
                          items={[
                            {
                              label: t(member.role === "agent" ? "makeAdmin" : "makeAgent"),
                              onSelect: () =>
                                manage(member, member.role === "agent" ? "promote" : "demote"),
                            },
                            {
                              label: t("remove"),
                              danger: true,
                              onSelect: () => manage(member, "remove"),
                            },
                          ]}
                        />
                      ) : null}
                    </>
                  }
                />
              );
            })}
          {pending.map((invitation) => (
            <SettingRow
              key={invitation.id}
              lead={<Avatar name={null} email={invitation.email} />}
              title={<EmailText email={invitation.email} />}
              value={t("pending", { days: daysUntil(invitation.expiresAt) })}
              action={
                <>
                  {role(invitation.role)}
                  <RowMenu
                    label={t("more", { name: invitation.email })}
                    items={[
                      { label: t("resend"), onSelect: () => act(invitation, "resend") },
                      {
                        label: t("revoke"),
                        danger: true,
                        onSelect: () => act(invitation, "revoke"),
                      },
                    ]}
                  />
                </>
              }
            />
          ))}
          {others.length > 0 ? (
            <MoreRow
              title={t("past")}
              value={t("pastCount", { count: others.length })}
              expanded={past}
              onClick={() => setPast((current) => !current)}
            >
              <ul className="list-plain">
                {others.map((invitation) => (
                  <li key={invitation.id}>
                    <EmailText email={invitation.email} /> · {t(`roles.${invitation.role}`)} ·{" "}
                    {t(`status.${invitation.status}`)}
                  </li>
                ))}
              </ul>
            </MoreRow>
          ) : null}
        </SettingRows>
      )}
      <p className="setting-note">{t("agentNote")}</p>

      {memberActions.dialog}
      {stepUp ? (
        <StepUpDialog
          methods={stepUp.methods}
          onCancel={() => setStepUp(null)}
          onDone={() => {
            const { retry } = stepUp;
            setStepUp(null);
            retry();
          }}
        />
      ) : null}
    </>
  );
}
