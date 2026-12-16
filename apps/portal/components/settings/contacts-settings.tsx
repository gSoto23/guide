"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { WorkspaceAssistant, WorkspaceContact } from "@guidesk/contracts";
import { formatPhone } from "@guidesk/domain";
import { problemOf } from "@/lib/properties-api";
import type { CurrentWorkspace } from "@/lib/use-workspace";
import { EmailText } from "../email-text";
import { LoadingSkeleton } from "../loading-skeleton";
import { SectionHeader, sectionTitleId } from "./section-header";
import { SectionMessage, type SectionNotice } from "./section-message";
import { EditorRow, SettingRow, SettingRows, Switch } from "./setting-rows";

type ContactBody = Omit<WorkspaceContact, "version">;
type Field = "urgentPhone" | "whatsappNumber" | "email";

const CHANNELS = [
  { field: "urgentPhone", type: "tel" },
  { field: "whatsappNumber", type: "tel", toggle: "whatsappEnabled" },
  { field: "email", type: "email", toggle: "emailEnabled" },
] as const satisfies readonly {
  field: Field;
  type: "tel" | "email";
  toggle?: "whatsappEnabled" | "emailEnabled";
}[];

const typed = (contact: WorkspaceContact, field: Field) =>
  contact[field] ? (field === "email" ? contact[field] : `+${contact[field]}`) : "";

const bodyOf = (contact: WorkspaceContact): ContactBody => ({
  whatsappNumber: typed(contact, "whatsappNumber") || null,
  whatsappEnabled: contact.whatsappEnabled,
  email: contact.email,
  emailEnabled: contact.emailEnabled,
  urgentPhone: typed(contact, "urgentPhone") || null,
});

/**
 * «Contactos y avisos» (founder 2026-12-16, from the Asistente card of spec 032c US2): the urgent
 * phone, the two channels for requests with their switches, and who hears about a question the chat
 * couldn't answer. Each row saves on its own over the latest values: `PUT /contact` for the
 * contacts, and `PUT /assistant` with the saved tone and instructions for the people. A conflict or
 * a field error keeps what the host typed. An invitado reads it.
 */
export function ContactsSettings({
  locale,
  workspace,
}: {
  locale: string;
  workspace: CurrentWorkspace;
}) {
  const t = useTranslations("settings.contacts");
  const assistantText = useTranslations("assistant");
  const contactText = useTranslations("requests.contact");
  const rows = useTranslations("settings.edit");
  const common = useTranslations("common");
  const errors = useTranslations("errors");
  const id = useId();
  const [contact, setContact] = useState<WorkspaceContact | null>(null);
  const [assistant, setAssistant] = useState<WorkspaceAssistant | null>(null);
  const [editing, setEditing] = useState<Field | "people" | null>(null);
  const [draft, setDraft] = useState("");
  // The editor opened from a switch that had no value: saving the value turns the channel on.
  const [turnOn, setTurnOn] = useState(false);
  const [people, setPeople] = useState<ReadonlySet<string>>(new Set());
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<SectionNotice | null>(null);

  const load = useCallback(async () => {
    const [nextContact, nextAssistant] = await Promise.all([
      workspace.api.get<WorkspaceContact>("/contact"),
      workspace.api.get<WorkspaceAssistant>("/assistant"),
    ]);
    setContact(nextContact);
    setAssistant(nextAssistant);
  }, [workspace]);

  useEffect(() => {
    load().catch(() => setMessage({ kind: "error", text: errors("internal_error") }));
  }, [load, errors]);

  const header = <SectionHeader locale={locale} section="contacts" />;
  if (!contact || !assistant) {
    return (
      <>
        {header}
        <SectionMessage message={message} />
        {message ? null : <LoadingSkeleton label={assistantText("loading")} />}
      </>
    );
  }
  const canEdit = assistant.canEdit && workspace.canManage;

  /**
   * Saves one change over the values last read, so nothing else on the page is sent back changed.
   * `fromEditor`: it closes the open editor; a switch leaves what is being typed in another row.
   */
  async function save(action: () => Promise<void>, fromEditor: boolean) {
    setBusy(true);
    setMessage(null);
    setFieldError(null);
    try {
      await action();
      if (fromEditor) setEditing(null);
      setMessage({ kind: "success", text: t("saved") });
    } catch (cause) {
      const problem = problemOf(cause);
      if (problem?.code === "version_conflict" || problem?.code === "settings_changed") {
        await load().catch(() => undefined);
        setMessage({
          kind: "error",
          text: fromEditor ? assistantText("conflict") : t("conflict"),
        });
      } else if (problem?.code === "validation_failed" && problem.fields) {
        const code = Object.values(problem.fields)[0]?.[0];
        setFieldError(
          code === "invalid_phone" || code === "channel_without_value"
            ? contactText(`errors.${code}`)
            : contactText("errors.invalid_email"),
        );
      } else {
        setMessage({ kind: "error", text: errors("internal_error") });
      }
    } finally {
      setBusy(false);
    }
  }

  const putContact = (
    current: WorkspaceContact,
    change: Partial<ContactBody>,
    fromEditor: boolean,
  ) =>
    void save(async () => {
      setContact(
        await workspace.api.put<WorkspaceContact>("/contact", {
          ...bodyOf(current),
          ...change,
          version: current.version,
        }),
      );
    }, fromEditor);

  const putPeople = (
    current: WorkspaceAssistant,
    contacts: WorkspaceAssistant["contacts"],
    fromEditor: boolean,
  ) =>
    void save(async () => {
      setAssistant(
        await workspace.api.put<WorkspaceAssistant>("/assistant", {
          version: current.version,
          tone: current.tone,
          instructions: current.instructions?.text ?? "",
          contacts,
        }),
      );
    }, fromEditor);

  function open(field: Field, fromSwitch = false) {
    setDraft(typed(contact!, field));
    setTurnOn(fromSwitch);
    setFieldError(null);
    setMessage(null);
    setEditing(field);
  }

  const shown = (field: Field) => {
    const value = contact[field];
    if (!value) {
      return field === "urgentPhone"
        ? t("urgentEmpty")
        : t(field === "email" ? "noEmail" : "noNumber");
    }
    return field === "email" ? (
      <EmailText email={value} />
    ) : (
      formatPhone(value).replaceAll(" ", " ")
    );
  };
  const titleOf = (field: Field) =>
    field === "urgentPhone" ? contactText("urgentPhone") : t(field);

  const chosen = assistant.contacts.mode === "selected" ? assistant.contacts.memberIds : null;
  const names = chosen
    ? assistant.members.filter((member) => chosen.includes(member.id)).map((member) => member.name)
    : [];
  const audience = chosen
    ? names.length > 0
      ? new Intl.ListFormat(locale).format(names)
      : assistantText("contacts.chosen", { count: 0 })
    : t("notifyHint");
  const pickPeople = () => {
    setPeople(new Set(chosen ?? []));
    setMessage(null);
    setEditing("people");
  };
  const cancel = (
    <button type="button" className="button button-secondary" onClick={() => setEditing(null)}>
      {common("cancel")}
    </button>
  );
  const submit = (
    <button type="submit" className="button button-primary" disabled={busy}>
      {busy ? assistantText("saving") : common("save")}
    </button>
  );
  const peopleForm = (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        putPeople(assistant, { mode: "selected", memberIds: [...people] }, true);
      }}
    >
      <fieldset className="setting-fields" disabled={busy}>
        <legend>{assistantText("contacts.selected")}</legend>
        <p className="field-hint">{assistantText("contacts.chosen", { count: people.size })}</p>
        <ul className="choice-list">
          {assistant.members.map((member) => (
            <li key={member.id}>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={people.has(member.id)}
                  onChange={(event) => {
                    const next = new Set(people);
                    if (event.target.checked) next.add(member.id);
                    else next.delete(member.id);
                    setPeople(next);
                  }}
                />
                {member.name}
                <span className="badge">{assistantText(`contacts.roles.${member.role}`)}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="actions">
        {submit}
        {cancel}
      </div>
    </form>
  );

  return (
    <>
      {header}
      <SectionMessage message={message} />
      {canEdit ? null : <p className="muted">{assistantText("readOnly")}</p>}
      <SettingRows labelledBy={sectionTitleId("contacts")}>
        {CHANNELS.map((channel) => {
          const { field, type } = channel;
          const toggle = "toggle" in channel ? channel.toggle : null;
          if (!canEdit) {
            return (
              <SettingRow
                key={field}
                title={titleOf(field)}
                value={shown(field)}
                action={
                  toggle ? (
                    <span
                      className={`badge ${contact[toggle] ? "badge-success" : "badge-neutral"}`}
                    >
                      {t(contact[toggle] ? "on" : "off")}
                    </span>
                  ) : null
                }
              />
            );
          }
          const inputId = `${id}-${field}`;
          const hint =
            field === "urgentPhone"
              ? contactText("urgentHint")
              : field === "whatsappNumber"
                ? contactText("whatsappHint")
                : null;
          const describedBy = [hint ? `${inputId}-hint` : "", fieldError ? `${inputId}-error` : ""]
            .filter(Boolean)
            .join(" ");
          return (
            <EditorRow
              key={field}
              title={titleOf(field)}
              value={shown(field)}
              action={contact[field] ? rows("change") : rows("add")}
              open={editing === field}
              onOpen={() => open(field)}
              control={
                toggle ? (
                  <Switch
                    label={titleOf(field)}
                    checked={contact[toggle]}
                    disabled={busy}
                    onChange={(on) => {
                      // A channel needs its value first: the switch opens the editor instead.
                      if (on && !contact[field]) open(field, true);
                      else putContact(contact, { [toggle]: on }, false);
                    }}
                  />
                ) : undefined
              }
            >
              <form
                noValidate
                onSubmit={(event: FormEvent) => {
                  event.preventDefault();
                  const value = draft.trim() || null;
                  const channelOn = !toggle
                    ? {}
                    : turnOn
                      ? { [toggle]: true }
                      : value
                        ? {}
                        : // Without a value the channel can't stay on.
                          { [toggle]: false };
                  putContact(contact, { [field]: value, ...channelOn }, true);
                }}
              >
                <label htmlFor={inputId}>{contactText(field)}</label>
                {hint ? (
                  <p className="field-hint" id={`${inputId}-hint`}>
                    {hint}
                  </p>
                ) : null}
                <input
                  id={inputId}
                  type={type}
                  autoComplete={type}
                  inputMode={type}
                  value={draft}
                  maxLength={type === "email" ? 254 : 40}
                  aria-invalid={fieldError ? true : undefined}
                  aria-describedby={describedBy || undefined}
                  onChange={(event) => setDraft(event.target.value)}
                />
                {fieldError ? (
                  <p className="field-error" id={`${inputId}-error`} role="alert">
                    {fieldError}
                  </p>
                ) : null}
                <div className="actions">
                  {submit}
                  {cancel}
                </div>
              </form>
            </EditorRow>
          );
        })}
        {canEdit ? (
          <EditorRow
            title={assistantText("contacts.title")}
            value={audience}
            action={chosen ? t("pickPeople") : undefined}
            open={editing === "people"}
            onOpen={pickPeople}
            control={
              <select
                aria-label={assistantText("contacts.title")}
                value={chosen || editing === "people" ? "selected" : "all"}
                disabled={busy}
                onChange={(event) => {
                  if (event.target.value === "selected") return pickPeople();
                  setEditing(null);
                  if (chosen) putPeople(assistant, { mode: "all" }, false);
                }}
              >
                <option value="all">{t("everyone")}</option>
                <option value="selected">{t("some")}</option>
              </select>
            }
          >
            {peopleForm}
          </EditorRow>
        ) : (
          <SettingRow
            title={assistantText("contacts.title")}
            value={chosen ? audience : t("everyone")}
          />
        )}
      </SettingRows>
      <p className="setting-note">{assistantText("contacts.emergencyNote")}</p>
    </>
  );
}
