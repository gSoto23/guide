"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { PropertyExtrasContact } from "@guidesk/contracts";
import { problemOf } from "@/lib/properties-api";
import type { CurrentWorkspace } from "@/lib/use-workspace";

type Field = "whatsappNumber" | "email";

/**
 * The house's own channel for extras requests (spec 032a Q6, FR-020): an optional WhatsApp number
 * and email that replace the workspace's for this house, each field on its own. The workspace's
 * values show as the fallback. Owners and admins save it; an invitado reads it.
 */
export function PropertyExtrasContactCard({
  workspace,
  propertyId,
}: {
  workspace: CurrentWorkspace;
  propertyId: string;
}) {
  const t = useTranslations("properties.settings.contact");
  const errors = useTranslations("errors");
  const id = useId();
  const path = `/properties/${propertyId}/extras-contact`;
  const [contact, setContact] = useState<PropertyExtrasContact | null>(null);
  const [form, setForm] = useState<Record<Field, string>>({ whatsappNumber: "", email: "" });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const readOnly = !workspace.canManage;

  const show = (loaded: PropertyExtrasContact) => {
    setContact(loaded);
    setForm({
      whatsappNumber: loaded.whatsappNumber ? `+${loaded.whatsappNumber}` : "",
      email: loaded.email ?? "",
    });
  };

  useEffect(() => {
    workspace.api
      .get<PropertyExtrasContact>(path)
      .then(show)
      .catch(() => setMessage({ kind: "error", text: errors("internal_error") }));
  }, [workspace, path, errors]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setFieldErrors({});
    try {
      show(
        await workspace.api.put<PropertyExtrasContact>(path, {
          whatsappNumber: form.whatsappNumber.trim() || null,
          email: form.email.trim() || null,
        }),
      );
      setMessage({ kind: "success", text: t("saved") });
    } catch (cause) {
      const problem = problemOf(cause);
      if (problem?.code === "validation_failed" && problem.fields) {
        setFieldErrors(problem.fields);
        setMessage({ kind: "error", text: t("invalid") });
      } else {
        setMessage({ kind: "error", text: errors("internal_error") });
      }
    }
    setBusy(false);
  }

  const fallback = (field: Field) => {
    const value = contact?.workspace[field];
    if (!value) return t("fallbackNone");
    return t("fallback", { value: field === "whatsappNumber" ? `+${value}` : value });
  };

  const input = (field: Field) => {
    const error = fieldErrors[field]?.[0]
      ? t(field === "whatsappNumber" ? "errors.invalid_phone" : "errors.invalid_email")
      : null;
    return (
      <div className="field">
        <label htmlFor={`${id}-${field}`}>{t(field)}</label>
        <p className="field-hint" id={`${id}-${field}-hint`}>
          {fallback(field)}
        </p>
        <input
          id={`${id}-${field}`}
          type={field === "email" ? "email" : "tel"}
          autoComplete={field === "email" ? "email" : "tel"}
          inputMode={field === "email" ? "email" : "tel"}
          value={form[field]}
          maxLength={field === "email" ? 254 : 40}
          aria-invalid={error ? true : undefined}
          aria-describedby={[`${id}-${field}-hint`, error ? `${id}-${field}-error` : ""]
            .filter(Boolean)
            .join(" ")}
          onChange={(event) => setForm({ ...form, [field]: event.target.value })}
        />
        {error ? (
          <p className="field-error" id={`${id}-${field}-error`}>
            {error}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("title")}</h2>
      <p className="muted">{t("intro")}</p>
      {readOnly ? <p className="muted">{t("readOnly")}</p> : null}
      {contact ? (
        <form onSubmit={(event) => void save(event)} noValidate>
          <fieldset disabled={readOnly || busy}>
            <legend className="visually-hidden">{t("title")}</legend>
            {input("whatsappNumber")}
            {input("email")}
          </fieldset>
          {!readOnly ? (
            <div className="actions">
              <button type="submit" className="button button-primary" disabled={busy}>
                {t("save")}
              </button>
            </div>
          ) : null}
        </form>
      ) : null}
      <div role="status" aria-live="polite">
        {message ? (
          <p className={`alert ${message.kind === "success" ? "alert-success" : "alert-error"}`}>
            {message.text}
          </p>
        ) : null}
      </div>
    </section>
  );
}
