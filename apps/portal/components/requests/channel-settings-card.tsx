"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { WorkspaceContact } from "@guidesk/contracts";
import { problemOf } from "@/lib/properties-api";
import type { CurrentWorkspace } from "@/lib/use-workspace";

interface ContactForm {
  whatsappNumber: string;
  whatsappEnabled: boolean;
  email: string;
  emailEnabled: boolean;
  urgentPhone: string;
}

const formOf = (contact: WorkspaceContact): ContactForm => ({
  whatsappNumber: contact.whatsappNumber ? `+${contact.whatsappNumber}` : "",
  whatsappEnabled: contact.whatsappEnabled,
  email: contact.email ?? "",
  emailEnabled: contact.emailEnabled,
  urgentPhone: contact.urgentPhone ? `+${contact.urgentPhone}` : "",
});

/**
 * «Cómo te llegan los pedidos» (spec 026 US3, FR-024): the WhatsApp number and email guests send
 * extras requests to, each with its switch, and the urgent phone for the emergency page, which
 * falls back to the WhatsApp number. Owners and admins save it; an Invitado reads it.
 */
export function ChannelSettingsCard({ workspace }: { workspace: CurrentWorkspace }) {
  const t = useTranslations("requests.contact");
  const errors = useTranslations("errors");
  const id = useId();
  const [contact, setContact] = useState<WorkspaceContact | null>(null);
  const [form, setForm] = useState<ContactForm | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const readOnly = !workspace.canManage;

  useEffect(() => {
    workspace.api
      .get<WorkspaceContact>("/contact")
      .then((loaded) => {
        setContact(loaded);
        setForm(formOf(loaded));
      })
      .catch(() => setMessage({ kind: "error", text: errors("internal_error") }));
  }, [workspace, errors]);

  if (!contact || !form) {
    // A failed load still shows the card with its error, instead of nothing.
    return message ? (
      <section className="card channel-settings" aria-labelledby={`${id}-title`}>
        <h2 id={`${id}-title`}>{t("title")}</h2>
        <p className="alert alert-error" role="alert">
          {message.text}
        </p>
      </section>
    ) : null;
  }
  const set = (change: Partial<ContactForm>) => setForm({ ...form, ...change });

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form || !contact) return;
    setBusy(true);
    setMessage(null);
    setFieldErrors({});
    try {
      const saved = await workspace.api.put<WorkspaceContact>("/contact", {
        whatsappNumber: form.whatsappNumber.trim() || null,
        whatsappEnabled: form.whatsappEnabled,
        email: form.email.trim() || null,
        emailEnabled: form.emailEnabled,
        urgentPhone: form.urgentPhone.trim() || null,
        version: contact.version,
      });
      setContact(saved);
      setForm(formOf(saved));
      setMessage({ kind: "success", text: t("saved") });
    } catch (cause) {
      const problem = problemOf(cause);
      if (problem?.code === "version_conflict") {
        const fresh = await workspace.api.get<WorkspaceContact>("/contact").catch(() => null);
        if (fresh) {
          setContact(fresh);
          setForm(formOf(fresh));
        }
        setMessage({ kind: "error", text: fresh ? t("conflict") : errors("internal_error") });
      } else if (problem?.code === "validation_failed" && problem.fields) {
        setFieldErrors(problem.fields);
        setMessage({ kind: "error", text: t("invalid") });
      } else {
        setMessage({ kind: "error", text: errors("internal_error") });
      }
    } finally {
      setBusy(false);
    }
  }

  /** The field's first error as a sentence: a known code, or the email format message. */
  const errorOf = (field: keyof ContactForm) => {
    const code = fieldErrors[field]?.[0];
    if (!code) return null;
    if (code === "invalid_phone" || code === "channel_without_value") return t(`errors.${code}`);
    return t("errors.invalid_email");
  };

  const textField = (
    field: "whatsappNumber" | "email" | "urgentPhone",
    type: "tel" | "email",
    hint?: string,
  ) => {
    const error = errorOf(field);
    const describedBy = [hint ? `${id}-${field}-hint` : "", error ? `${id}-${field}-error` : ""]
      .filter(Boolean)
      .join(" ");
    return (
      <div className="field">
        <label htmlFor={`${id}-${field}`}>{t(field)}</label>
        {hint && (
          <p className="field-hint" id={`${id}-${field}-hint`}>
            {hint}
          </p>
        )}
        <input
          id={`${id}-${field}`}
          type={type}
          autoComplete={type === "email" ? "email" : "tel"}
          inputMode={type === "tel" ? "tel" : "email"}
          value={form[field]}
          maxLength={type === "email" ? 254 : 40}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          onChange={(event) => set({ [field]: event.target.value })}
        />
        {error && (
          <p className="field-error" id={`${id}-${field}-error`}>
            {error}
          </p>
        )}
      </div>
    );
  };

  return (
    <section className="card channel-settings" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("title")}</h2>
      <p className="muted">{t("intro")}</p>
      {readOnly && <p className="muted">{t("readOnly")}</p>}
      <form onSubmit={(event) => void save(event)} noValidate>
        <fieldset disabled={readOnly || busy}>
          <legend className="visually-hidden">{t("title")}</legend>
          {textField("whatsappNumber", "tel", t("whatsappHint"))}
          <label className="choice">
            <input
              type="checkbox"
              checked={form.whatsappEnabled}
              onChange={(event) => set({ whatsappEnabled: event.target.checked })}
            />
            {t("whatsappEnabled")}
          </label>
          {textField("email", "email")}
          <label className="choice">
            <input
              type="checkbox"
              checked={form.emailEnabled}
              onChange={(event) => set({ emailEnabled: event.target.checked })}
            />
            {t("emailEnabled")}
          </label>
          {textField("urgentPhone", "tel", t("urgentHint"))}
        </fieldset>
        <div role="status" aria-live="polite">
          {message && (
            <p className={`alert ${message.kind === "success" ? "alert-success" : "alert-error"}`}>
              {message.text}
            </p>
          )}
        </div>
        {!readOnly && (
          <div className="actions">
            <button type="submit" className="button button-primary" disabled={busy}>
              {t("save")}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
