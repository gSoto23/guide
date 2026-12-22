"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { apiFetch, ApiError } from "@/lib/api";
import { useMeContext } from "@/lib/me-context";
import { sectionForAnchor, sectionPath } from "@/lib/settings-sections";
import { errorKey, useStepUp } from "@/lib/use-step-up";
import { useConfirm } from "@/components/confirm-dialog";
import { EmailText } from "../email-text";
import { AlertsRow } from "./alerts-row";
import { SectionHeader, sectionTitleId } from "./section-header";
import { SectionMessage, type SectionNotice } from "./section-message";
import { EditorRow, MoreRow, SettingGroup, SettingRow, SettingRows } from "./setting-rows";
import { leaveSignedOut } from "@/lib/full-load";

const KNOWN = [
  "forbidden",
  "gone",
  "validation_failed",
  "rate_limited",
  "email_in_use",
  "owns_shared_workspace",
] as const;

/**
 * «Mi cuenta» in Ajustes (FR-028, FR-029, T099; founder 2026-12-16): the email with its code, the
 * alerts on this device, the data export, the other places this email opens, and last, deleting the
 * account, whose full warning comes before the confirmation.
 */
export function AccountSettings({ locale }: { locale: string }) {
  const t = useTranslations("settings.account");
  const rows = useTranslations("settings.edit");
  const common = useTranslations("common");
  const provider = useTranslations("provider.link");
  const admin = useTranslations("admin.frame");
  const ask = useConfirm();
  const errors = useTranslations("errors");
  const router = useRouter();
  const context = useMeContext();
  const me = context?.me ?? null;
  const { run, dialog } = useStepUp();
  const [newEmail, setNewEmail] = useState("");
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [editing, setEditing] = useState(false);
  const codeInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<SectionNotice | null>(null);

  // The code's step replaces the address's: the focus follows it.
  useEffect(() => {
    if (codeSentTo) codeInput.current?.focus();
  }, [codeSentTo]);

  // «Espacio de trabajo» was a card of this page until 2026-12-16: its old address still works.
  useEffect(() => {
    const section = sectionForAnchor(window.location.hash);
    if (section) router.replace(sectionPath(locale, section));
  }, [locale, router]);

  if (!me) return null;

  async function attempt(action: () => Promise<void>) {
    setMessage(null);
    try {
      await action();
    } catch (error) {
      setMessage({ kind: "error", text: errors(errorKey(error, KNOWN)) });
    }
  }

  function closeEmail() {
    setEditing(false);
    setCodeSentTo(null);
    setCode("");
    setNewEmail("");
  }

  const requestCode = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      const sent = await run(() =>
        apiFetch("/api/v1/me/email-change", { method: "POST", body: { newEmail } }),
      );
      if (sent === undefined) return;
      const normalized = newEmail.trim().toLowerCase();
      setCodeSentTo(normalized);
      setMessage({ kind: "info", text: t("codeSent", { email: normalized }) });
    });
  };

  const confirm = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      const result = await apiFetch<{ email: string }>("/api/v1/me/email-change/confirm", {
        method: "POST",
        body: { code },
      });
      await context?.refresh();
      closeEmail();
      setMessage({ kind: "success", text: t("changed", { email: result.email }) });
    });
  };

  const download = () =>
    void attempt(async () => {
      const data = await run(() => apiFetch<{ exportedAt: string }>("/api/v1/me/export"));
      if (!data) return;
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `guidesk-export-${data.exportedAt.slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
    });

  const remove = () => {
    void attempt(async () => {
      const confirmed = await ask({
        title: t("deleteConfirm"),
        body: t("deleteBody"),
        action: t("delete"),
        danger: true,
      });
      if (!confirmed) return;
      try {
        const scheduled = await run(() => apiFetch("/api/v1/me", { method: "DELETE" }));
        if (scheduled === undefined) return;
      } catch (error) {
        if (error instanceof ApiError && error.problem.status === 401) {
          leaveSignedOut(`/${locale}/sign-in`);
          return;
        }
        throw error;
      }
      leaveSignedOut(`/${locale}/sign-in`);
    });
  };

  const cancel = (
    <button type="button" className="button button-secondary" onClick={closeEmail}>
      {common("cancel")}
    </button>
  );

  return (
    <>
      <SectionHeader locale={locale} section="account" />
      <SectionMessage message={message} />
      <SettingRows labelledBy={sectionTitleId("account")}>
        <EditorRow
          title={t("emailTitle")}
          value={<EmailText email={me.user.email} />}
          action={rows("change")}
          open={editing}
          onOpen={() => {
            setMessage(null);
            setEditing(true);
          }}
        >
          {codeSentTo ? (
            <form onSubmit={confirm} noValidate>
              <label htmlFor="email-code">{t("codeLabel")}</label>
              <input
                ref={codeInput}
                id="email-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              />
              <div className="actions">
                <button
                  type="submit"
                  className="button button-primary"
                  disabled={code.length !== 6}
                >
                  {t("confirm")}
                </button>
                {cancel}
              </div>
            </form>
          ) : (
            <form onSubmit={requestCode} noValidate>
              <label htmlFor="new-email">{t("newEmail")}</label>
              <input
                id="new-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={newEmail}
                onChange={(event) => setNewEmail(event.target.value)}
              />
              <div className="actions">
                <button
                  type="submit"
                  className="button button-primary"
                  disabled={!newEmail.includes("@")}
                >
                  {t("sendCode")}
                </button>
                {cancel}
              </div>
            </form>
          )}
        </EditorRow>
        <AlertsRow onMessage={setMessage} />
        <SettingRow
          title={t("exportTitle")}
          value={t("exportBody")}
          action={
            <button
              type="button"
              className="button button-secondary"
              aria-label={t("exportName")}
              onClick={download}
            >
              {t("export")}
            </button>
          }
        />
      </SettingRows>

      {me.hasProviderAccess || me.isStaff ? (
        <SettingGroup title={t("otherTitle")}>
          {me.hasProviderAccess ? (
            <MoreRow
              title={provider("title")}
              value={provider("body")}
              href={`/${locale}/provider`}
            />
          ) : null}
          {me.isStaff ? (
            <MoreRow
              title={admin("linkTitle")}
              value={admin("linkBody")}
              href={`/${locale}/admin`}
            />
          ) : null}
        </SettingGroup>
      ) : null}

      <SettingGroup title={t("deleteTitle")}>
        <MoreRow danger title={t("delete")} value={t("deleteHint")} onClick={remove} />
      </SettingGroup>
      {dialog}
    </>
  );
}
