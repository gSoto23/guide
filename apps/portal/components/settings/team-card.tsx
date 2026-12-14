"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { Invitation, InvitationList, MemberList } from "@guidesk/contracts";
import { ApiError, apiFetch } from "@/lib/api";
import type { StepUpMethod } from "@/lib/step-up";
import type { CurrentWorkspace } from "@/lib/use-workspace";
import { useStepUp } from "@/lib/use-step-up";
import { Avatar } from "@/components/avatar";
import { useConfirm } from "@/components/confirm-dialog";
import { EmailText } from "@/components/email-text";
import { StepUpDialog } from "@/components/step-up-dialog";

const KNOWN_ERRORS = new Set([
  "forbidden",
  "mfa_enrollment_required",
  "not_found",
  "gone",
  "validation_failed",
  "rate_limited",
  "seat_limit_reached",
  "already_member",
  "already_invited",
  "idempotency_conflict",
  "workspace_pending_deletion",
]);

/**
 * «Equipo» in Ajustes (spec 032c US2; FR-016, FR-018, FR-025 of the first spec): invite with a
 * step-up, the members with their roles, and the invitations, plus what an invitado can't do.
 * Removing someone asks with the app's dialog. Owners and admins only.
 */
export function TeamCard({
  locale,
  workspace,
  userId,
}: {
  locale: string;
  workspace: CurrentWorkspace;
  userId: string;
}) {
  const t = useTranslations("team");
  const errors = useTranslations("errors");
  const ask = useConfirm();
  const id = useId();
  const [members, setMembers] = useState<MemberList["members"]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [seats, setSeats] = useState<InvitationList["seats"] | null>(null);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "agent">("agent");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "info" | "error"; text: string } | null>(null);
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
    setSeats(invitationList.seats);
  }, [base]);

  useEffect(() => {
    void refresh().catch(() => undefined);
  }, [refresh]);

  function showError(error: unknown) {
    const code = error instanceof ApiError ? error.problem.code : "internal_error";
    setMessage({ kind: "error", text: errors(KNOWN_ERRORS.has(code) ? code : "internal_error") });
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
        setMessage({ kind: "info", text: t("resent") });
      } else {
        await apiFetch(`${base}/invitations/${invitation.id}`, { method: "DELETE" });
        setMessage({ kind: "info", text: t("revoked") });
      }
      await refresh();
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
      await refresh();
    } catch (error) {
      showError(error);
    }
  }

  const titleId = `${id}-title`;
  return (
    <section id="equipo" className="card settings-card-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>{t("title")}</h2>
      <p className="settings-note">{t("agentNote")}</p>

      <h3 id={`${id}-invite`}>{t("inviteTitle")}</h3>
      {seats ? (
        <p className="muted">
          {seats.limit === null
            ? t("seatsUnlimited", { used: seats.used })
            : t("seats", { used: seats.used, limit: seats.limit })}
        </p>
      ) : null}
      <form onSubmit={invite} noValidate aria-labelledby={`${id}-invite`}>
        <label htmlFor="invite-email">{t("emailLabel")}</label>
        <input
          id="invite-email"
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
        <button
          type="submit"
          className="button button-primary"
          disabled={busy || !email.includes("@")}
        >
          {busy ? t("sending") : t("send")}
        </button>
      </form>

      {message ? (
        <p
          className={`alert ${message.kind === "error" ? "alert-error" : "alert-info"}`}
          role={message.kind === "error" ? "alert" : "status"}
        >
          {message.text}
          {message.kind === "error" && message.text === errors("mfa_enrollment_required") ? (
            <>
              {" "}
              <Link href={`/${locale}/settings/security`}>{t("securityLink")}</Link>
            </>
          ) : null}
        </p>
      ) : null}

      <h3>{t("membersTitle")}</h3>
      <ul className="team-list">
        {members.map((member) => (
          <li key={member.membershipId} className="member-row">
            <Avatar name={member.name} email={member.email} />
            {member.name ? `${member.name} · ` : ""}
            <EmailText email={member.email} />
            {member.userId === userId ? ` (${t("you")})` : ""} · {t(`roles.${member.role}`)}
            {member.role !== "owner" && member.userId !== userId ? (
              <>
                {" "}
                <button
                  type="button"
                  className="button button-link"
                  onClick={() =>
                    void manage(member, member.role === "agent" ? "promote" : "demote")
                  }
                >
                  {member.role === "agent" ? t("makeAdmin") : t("makeAgent")}
                </button>
                <button
                  type="button"
                  className="button button-link"
                  onClick={() => void manage(member, "remove")}
                >
                  {t("remove")}
                </button>
              </>
            ) : null}
          </li>
        ))}
      </ul>

      <h3>{t("invitationsTitle")}</h3>
      {invitations.length === 0 ? <p className="muted">{t("noInvitations")}</p> : null}
      <ul className="team-list">
        {invitations.map((invitation) => (
          <li key={invitation.id}>
            <EmailText email={invitation.email} /> · {t(`roles.${invitation.role}`)} ·{" "}
            {t(`status.${invitation.status}`)}
            {invitation.status === "pending" ? (
              <>
                {" · "}
                {t("expires", {
                  date: new Date(invitation.expiresAt).toLocaleDateString(locale),
                })}{" "}
                <button
                  type="button"
                  className="button button-link"
                  onClick={() => void act(invitation, "resend")}
                >
                  {t("resend")}
                </button>
                <button
                  type="button"
                  className="button button-link"
                  onClick={() => void act(invitation, "revoke")}
                >
                  {t("revoke")}
                </button>
              </>
            ) : null}
          </li>
        ))}
      </ul>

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
    </section>
  );
}
