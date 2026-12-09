"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type {
  AssistantGroups,
  AssistantInstructions,
  AssistantMember,
  WorkspaceAssistant,
} from "@guidesk/contracts";
import { INSTRUCTIONS_MAX as INSTRUCTIONS_MAX_LENGTH } from "@/lib/assistant";
import { problemOf } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { AssistantTestPanel } from "./assistant-test-panel";

interface FormState {
  version: number;
  groups: AssistantGroups;
  instructions: string;
  saved: AssistantInstructions | null;
  members: AssistantMember[];
  canEdit: boolean;
}

function fromWorkspace(data: WorkspaceAssistant): FormState {
  return {
    version: data.version,
    groups: { tone: data.tone, contacts: data.contacts },
    instructions: data.instructions?.text ?? "",
    saved: data.instructions,
    members: data.members,
    canEdit: data.canEdit,
  };
}

/**
 * The assistant's settings (feature 007 US3, US4, spec 025 FR-009): tone, escalation contacts and
 * custom instructions for the whole workspace, then "test the assistant" on one property. Owners
 * and admins save; members read. A save based on old values reloads them (FR-016).
 */
export function AssistantSettingsForm({
  locale,
  testPropertyId,
}: {
  locale: string;
  testPropertyId?: string;
}) {
  const t = useTranslations("assistant");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const id = useId();
  const [state, setState] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [issues, setIssues] = useState<string[]>([]);

  const load = useCallback(async () => {
    if (!workspace) return;
    try {
      setState(fromWorkspace(await workspace.api.get<WorkspaceAssistant>("/assistant")));
    } catch {
      setMessage({ kind: "error", text: errors("internal_error") });
    }
  }, [workspace, errors]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!workspace || !state) {
    return message ? (
      <p className="alert alert-error" role="alert">
        {message.text}
      </p>
    ) : null;
  }

  const editable = state.canEdit && !busy;
  const setGroup = <K extends keyof AssistantGroups>(group: K, value: AssistantGroups[K]) =>
    setState((current) =>
      current ? { ...current, groups: { ...current.groups, [group]: value } } : current,
    );

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!workspace || !state) return;
    setBusy(true);
    setMessage(null);
    setIssues([]);
    try {
      const body = { version: state.version, ...state.groups, instructions: state.instructions };
      setState(fromWorkspace(await workspace.api.put<WorkspaceAssistant>("/assistant", body)));
      setMessage({ kind: "success", text: t("saved") });
    } catch (cause) {
      const problem = problemOf(cause);
      const code = problem?.code;
      if (code === "settings_changed") {
        await load();
        setMessage({ kind: "error", text: t("conflict") });
      } else if (code === "instructions_invalid") {
        setIssues(Array.isArray(problem?.issues) ? (problem.issues as string[]) : []);
        setMessage({ kind: "error", text: t("instructions.issuesIntro") });
      } else {
        setMessage({ kind: "error", text: errors("internal_error") });
      }
    } finally {
      setBusy(false);
    }
  }

  const { tone, contacts } = state.groups;
  const chosen = new Set(contacts.mode === "selected" ? contacts.memberIds : []);
  const length = [...state.instructions].length;

  return (
    <>
      <form className="assistant-settings" onSubmit={(event) => void save(event)} noValidate>
        <h1>{t("title")}</h1>
        <p className="muted">{t("workspaceBody")}</p>
        {!state.canEdit && <p className="muted">{t("readOnly")}</p>}

        <section className="card" aria-labelledby={`${id}-tone`}>
          <h2 id={`${id}-tone`}>{t("tone.title")}</h2>
          <p className="muted">{t("tone.body")}</p>
          <fieldset className="choices" disabled={!editable}>
            <legend className="visually-hidden">{t("tone.title")}</legend>
            {(["casual", "formal"] as const).map((option) => (
              <label key={option} className="choice">
                <input
                  type="radio"
                  name={`${id}-tone`}
                  value={option}
                  checked={tone === option}
                  onChange={() => setGroup("tone", option)}
                />
                {t(`tone.${option}`)}
              </label>
            ))}
          </fieldset>
        </section>

        <section className="card" aria-labelledby={`${id}-contacts`}>
          <h2 id={`${id}-contacts`}>{t("contacts.title")}</h2>
          <p className="muted">{t("contacts.body")}</p>
          <fieldset className="choices" disabled={!editable}>
            <legend className="visually-hidden">{t("contacts.title")}</legend>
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
          </fieldset>
          {contacts.mode === "selected" && (
            <>
              <p className="field-hint">{t("contacts.chosen", { count: chosen.size })}</p>
              <ul className="choice-list">
                {state.members.map((member) => (
                  <li key={member.id}>
                    <label className="checkbox">
                      <input
                        type="checkbox"
                        checked={chosen.has(member.id)}
                        disabled={!editable}
                        onChange={(event) => {
                          const next = new Set(chosen);
                          if (event.target.checked) next.add(member.id);
                          else next.delete(member.id);
                          setGroup("contacts", { mode: "selected", memberIds: [...next] });
                        }}
                      />
                      {member.name}
                      <span className="badge">{t(`contacts.roles.${member.role}`)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="field-hint">{t("contacts.emergencyNote")}</p>
        </section>

        <section className="card" aria-labelledby={`${id}-instructions`}>
          <h2 id={`${id}-instructions`}>{t("instructions.title")}</h2>
          <p className="muted">{t("instructions.body")}</p>
          <label htmlFor={`${id}-instructions-text`}>{t("instructions.label")}</label>
          <textarea
            id={`${id}-instructions-text`}
            rows={4}
            maxLength={INSTRUCTIONS_MAX_LENGTH}
            value={state.instructions}
            placeholder={t("instructions.placeholder")}
            disabled={!editable}
            aria-describedby={`${id}-instructions-counter`}
            onChange={(event) => setState({ ...state, instructions: event.target.value })}
          />
          <span id={`${id}-instructions-counter`} className="field-hint">
            {t("instructions.counter", { count: length })}
          </span>
          {state.saved && (
            <p className="field-hint">
              {state.saved.updatedBy
                ? t("instructions.updated", {
                    date: new Date(state.saved.updatedAt).toLocaleDateString(locale, {
                      dateStyle: "medium",
                    }),
                    name: state.saved.updatedBy,
                  })
                : t("instructions.updatedNoName", {
                    date: new Date(state.saved.updatedAt).toLocaleDateString(locale, {
                      dateStyle: "medium",
                    }),
                  })}
            </p>
          )}
          {issues.length > 0 && (
            <ul className="field-error">
              {issues.map((issue) => (
                <li key={issue}>{t(`instructions.issues.${issue}`)}</li>
              ))}
            </ul>
          )}
        </section>

        {message && (
          <p
            className={`alert ${message.kind === "error" ? "alert-error" : "alert-success"}`}
            role={message.kind === "error" ? "alert" : "status"}
          >
            {message.text}
          </p>
        )}
        {state.canEdit && (
          <div className="actions">
            <button type="submit" className="button button-primary" disabled={busy}>
              {busy ? t("saving") : t("save")}
            </button>
          </div>
        )}
      </form>
      <AssistantTestPanel locale={locale} initialPropertyId={testPropertyId} />
    </>
  );
}
