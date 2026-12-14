"use client";

import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type {
  AssistantGroups,
  AssistantInstructions,
  AssistantMember,
  WorkspaceAssistant,
  WorkspaceContact,
} from "@guidesk/contracts";
import { INSTRUCTIONS_MAX as INSTRUCTIONS_MAX_LENGTH } from "@/lib/assistant";
import { problemOf } from "@/lib/properties-api";
import type { CurrentWorkspace } from "@/lib/use-workspace";

interface AssistantForm {
  groups: AssistantGroups;
  instructions: string;
}

interface ContactForm {
  whatsappNumber: string;
  whatsappEnabled: boolean;
  email: string;
  emailEnabled: boolean;
  urgentPhone: string;
}

interface Loaded {
  assistant: WorkspaceAssistant;
  contact: WorkspaceContact;
}

const assistantFormOf = (data: WorkspaceAssistant): AssistantForm => ({
  groups: { tone: data.tone, contacts: data.contacts },
  instructions: data.instructions?.text ?? "",
});

const contactFormOf = (contact: WorkspaceContact): ContactForm => ({
  whatsappNumber: contact.whatsappNumber ? `+${contact.whatsappNumber}` : "",
  whatsappEnabled: contact.whatsappEnabled,
  email: contact.email ?? "",
  emailEnabled: contact.emailEnabled,
  urgentPhone: contact.urgentPhone ? `+${contact.urgentPhone}` : "",
});

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * «Asistente» in Ajustes (spec 032c US2, research R6): the tone as a two-option control, the
 * instructions, the workspace contacts guests reach (urgent phone, WhatsApp and email, each with
 * its switch), and who hears about a question the chat couldn't answer. One «Guardar» sends what
 * changed: `PUT /assistant`, then `PUT /contact`, each with its own version. A conflict or a
 * field error keeps what the host typed. Owners and admins save; an invitado reads it.
 */
export function AssistantSettingsCard({
  locale,
  workspace,
}: {
  locale: string;
  workspace: CurrentWorkspace;
}) {
  const t = useTranslations("assistant");
  const contactText = useTranslations("requests.contact");
  const errors = useTranslations("errors");
  const id = useId();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [form, setForm] = useState<AssistantForm | null>(null);
  const [contact, setContact] = useState<ContactForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const fetchBoth = useCallback(
    async (): Promise<Loaded> => ({
      assistant: await workspace.api.get<WorkspaceAssistant>("/assistant"),
      contact: await workspace.api.get<WorkspaceContact>("/contact"),
    }),
    [workspace],
  );

  useEffect(() => {
    let active = true;
    fetchBoth()
      .then((both) => {
        if (!active) return;
        setLoaded(both);
        setForm(assistantFormOf(both.assistant));
        setContact(contactFormOf(both.contact));
      })
      .catch(() => active && setMessage({ kind: "error", text: errors("internal_error") }));
    return () => {
      active = false;
    };
  }, [fetchBoth, errors]);

  const titleId = `${id}-title`;
  const shell = (children: ReactNode) => (
    <section id="asistente" className="card settings-card-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>{t("title")}</h2>
      {children}
    </section>
  );

  if (!loaded || !form || !contact) {
    return shell(
      message ? (
        <p className="alert alert-error" role="alert">
          {message.text}
        </p>
      ) : (
        <p className="muted">{t("loading")}</p>
      ),
    );
  }

  const canEdit = loaded.assistant.canEdit && workspace.canManage;
  const editable = canEdit && !busy;
  const setGroup = <K extends keyof AssistantGroups>(group: K, value: AssistantGroups[K]) =>
    setForm({ ...form, groups: { ...form.groups, [group]: value } });
  const setContactField = (change: Partial<ContactForm>) => setContact({ ...contact, ...change });

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!loaded || !form || !contact) return;
    setBusy(true);
    setMessage(null);
    setIssues([]);
    setFieldErrors({});
    let next = loaded;
    try {
      if (!same(form, assistantFormOf(loaded.assistant))) {
        try {
          const assistant = await workspace.api.put<WorkspaceAssistant>("/assistant", {
            version: loaded.assistant.version,
            ...form.groups,
            instructions: form.instructions,
          });
          next = { ...next, assistant };
          setForm(assistantFormOf(assistant));
        } catch (cause) {
          const problem = problemOf(cause);
          if (problem?.code === "settings_changed") {
            // The newer version is kept for the next save; what the host typed stays.
            const fresh = await fetchBoth().catch(() => null);
            if (fresh) setLoaded({ ...next, assistant: fresh.assistant });
            setMessage({ kind: "error", text: t("conflict") });
          } else if (problem?.code === "instructions_invalid") {
            setIssues(Array.isArray(problem.issues) ? (problem.issues as string[]) : []);
            setMessage({ kind: "error", text: t("instructions.issuesIntro") });
          } else {
            setMessage({ kind: "error", text: errors("internal_error") });
          }
          return;
        }
      }
      if (!same(contact, contactFormOf(loaded.contact))) {
        try {
          const saved = await workspace.api.put<WorkspaceContact>("/contact", {
            whatsappNumber: contact.whatsappNumber.trim() || null,
            whatsappEnabled: contact.whatsappEnabled,
            email: contact.email.trim() || null,
            emailEnabled: contact.emailEnabled,
            urgentPhone: contact.urgentPhone.trim() || null,
            version: loaded.contact.version,
          });
          next = { ...next, contact: saved };
          setContact(contactFormOf(saved));
        } catch (cause) {
          const problem = problemOf(cause);
          setLoaded(next);
          if (problem?.code === "version_conflict") {
            const fresh = await workspace.api.get<WorkspaceContact>("/contact").catch(() => null);
            if (fresh) setLoaded({ ...next, contact: fresh });
            setMessage({ kind: "error", text: t("conflict") });
          } else if (problem?.code === "validation_failed" && problem.fields) {
            setFieldErrors(problem.fields);
            setMessage({ kind: "error", text: contactText("invalid") });
          } else {
            setMessage({ kind: "error", text: errors("internal_error") });
          }
          return;
        }
      }
      setLoaded(next);
      setMessage({ kind: "success", text: t("saved") });
    } finally {
      setBusy(false);
    }
  }

  /** A contact field's first error as a sentence: a known code, or the email format message. */
  const errorOf = (field: keyof ContactForm) => {
    const code = fieldErrors[field]?.[0];
    if (!code) return null;
    if (code === "invalid_phone" || code === "channel_without_value") {
      return contactText(`errors.${code}`);
    }
    return contactText("errors.invalid_email");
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
        <label htmlFor={`${id}-${field}`}>{contactText(field)}</label>
        {hint ? (
          <p className="field-hint" id={`${id}-${field}-hint`}>
            {hint}
          </p>
        ) : null}
        <input
          id={`${id}-${field}`}
          type={type}
          autoComplete={type === "email" ? "email" : "tel"}
          inputMode={type === "tel" ? "tel" : "email"}
          value={contact[field]}
          maxLength={type === "email" ? 254 : 40}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          onChange={(event) => setContactField({ [field]: event.target.value })}
        />
        {error ? (
          <p className="field-error" id={`${id}-${field}-error`}>
            {error}
          </p>
        ) : null}
      </div>
    );
  };

  const { tone, contacts } = form.groups;
  const chosen = new Set(contacts.mode === "selected" ? contacts.memberIds : []);
  const saved: AssistantInstructions | null = loaded.assistant.instructions;
  const members: AssistantMember[] = loaded.assistant.members;
  const dateOf = (iso: string) => new Date(iso).toLocaleDateString(locale, { dateStyle: "medium" });

  return shell(
    <form className="assistant-settings" onSubmit={(event) => void save(event)} noValidate>
      <p className="muted">{t("workspaceBody")}</p>
      {canEdit ? null : <p className="muted">{t("readOnly")}</p>}
      <fieldset disabled={!editable} className="settings-fields">
        <legend className="visually-hidden">{t("title")}</legend>

        <fieldset className="segmented-choice">
          <legend>{t("tone.title")}</legend>
          <p className="field-hint">{t("tone.body")}</p>
          <div className="segmented">
            {(["casual", "formal"] as const).map((option) => (
              <label key={option} className="segmented-option">
                <input
                  type="radio"
                  name={`${id}-tone`}
                  value={option}
                  checked={tone === option}
                  onChange={() => setGroup("tone", option)}
                />
                <span>{t(`tone.${option}`)}</span>
              </label>
            ))}
          </div>
          <p className="field-hint">{t(`tone.hint.${tone}`)}</p>
        </fieldset>

        <div className="field">
          <label htmlFor={`${id}-instructions`}>{t("instructions.label")}</label>
          <p className="field-hint" id={`${id}-instructions-hint`}>
            {t("instructions.body")}
          </p>
          <textarea
            id={`${id}-instructions`}
            rows={4}
            maxLength={INSTRUCTIONS_MAX_LENGTH}
            value={form.instructions}
            placeholder={t("instructions.placeholder")}
            aria-describedby={`${id}-instructions-hint ${id}-instructions-counter`}
            aria-invalid={issues.length > 0 ? true : undefined}
            onChange={(event) => setForm({ ...form, instructions: event.target.value })}
          />
          <span id={`${id}-instructions-counter`} className="field-hint">
            {t("instructions.counter", { count: [...form.instructions].length })}
          </span>
          {saved ? (
            <p className="field-hint">
              {saved.updatedBy
                ? t("instructions.updated", {
                    date: dateOf(saved.updatedAt),
                    name: saved.updatedBy,
                  })
                : t("instructions.updatedNoName", { date: dateOf(saved.updatedAt) })}
            </p>
          ) : null}
          {issues.length > 0 ? (
            <ul className="field-error">
              {issues.map((issue) => (
                <li key={issue}>{t(`instructions.issues.${issue}`)}</li>
              ))}
            </ul>
          ) : null}
        </div>

        <fieldset>
          <legend>{t("channels.title")}</legend>
          <p className="field-hint">{t("channels.body")}</p>
          {textField("urgentPhone", "tel", contactText("urgentHint"))}
          {textField("whatsappNumber", "tel", contactText("whatsappHint"))}
          <label className="choice">
            <input
              type="checkbox"
              checked={contact.whatsappEnabled}
              onChange={(event) => setContactField({ whatsappEnabled: event.target.checked })}
            />
            {contactText("whatsappEnabled")}
          </label>
          {textField("email", "email")}
          <label className="choice">
            <input
              type="checkbox"
              checked={contact.emailEnabled}
              onChange={(event) => setContactField({ emailEnabled: event.target.checked })}
            />
            {contactText("emailEnabled")}
          </label>
        </fieldset>

        <fieldset>
          <legend>{t("contacts.title")}</legend>
          <p className="field-hint">{t("contacts.body")}</p>
          <div className="choices">
            <label className="choice">
              <input
                type="radio"
                name={`${id}-contacts`}
                checked={contacts.mode === "all"}
                onChange={() => setGroup("contacts", { mode: "all" })}
              />
              {t("contacts.all")}
            </label>
            <label className="choice">
              <input
                type="radio"
                name={`${id}-contacts`}
                checked={contacts.mode === "selected"}
                onChange={() => setGroup("contacts", { mode: "selected", memberIds: [] })}
              />
              {t("contacts.selected")}
            </label>
          </div>
          {contacts.mode === "selected" ? (
            <>
              <p className="field-hint">{t("contacts.chosen", { count: chosen.size })}</p>
              <ul className="choice-list">
                {members.map((member) => (
                  <li key={member.id}>
                    <label className="checkbox">
                      <input
                        type="checkbox"
                        checked={chosen.has(member.id)}
                        onChange={(event) => {
                          const picked = new Set(chosen);
                          if (event.target.checked) picked.add(member.id);
                          else picked.delete(member.id);
                          setGroup("contacts", { mode: "selected", memberIds: [...picked] });
                        }}
                      />
                      {member.name}
                      <span className="badge">{t(`contacts.roles.${member.role}`)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <p className="field-hint">{t("contacts.emergencyNote")}</p>
        </fieldset>
      </fieldset>

      <p className="settings-note">{t("guideOnly")}</p>

      <div role="status" aria-live="polite">
        {message ? (
          <p className={`alert ${message.kind === "error" ? "alert-error" : "alert-success"}`}>
            {message.text}
          </p>
        ) : null}
      </div>
      {canEdit ? (
        <div className="actions">
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? t("saving") : t("save")}
          </button>
        </div>
      ) : null}
    </form>,
  );
}
