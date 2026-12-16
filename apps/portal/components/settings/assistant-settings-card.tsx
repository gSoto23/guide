"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { AssistantGroups, WorkspaceAssistant } from "@guidesk/contracts";
import { INSTRUCTIONS_MAX as INSTRUCTIONS_MAX_LENGTH } from "@/lib/assistant";
import { problemOf } from "@/lib/properties-api";
import type { CurrentWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { SaveBar } from "../save-bar";
import { SectionHeader } from "./section-header";
import { SectionMessage, type SectionNotice } from "./section-message";

interface AssistantForm {
  tone: AssistantGroups["tone"];
  instructions: string;
}

const formOf = (data: WorkspaceAssistant): AssistantForm => ({
  tone: data.tone,
  instructions: data.instructions?.text ?? "",
});

/**
 * «Asistente» in Ajustes (spec 032c US2, research R6; founder 2026-12-16): the tone as a two-option
 * control and the instructions, with their «Guardar». `PUT /assistant` also takes who hears about
 * an unanswered question, which is in «Contactos y avisos»: this page sends the saved one back. A
 * conflict keeps what the host typed. Owners and admins save; an invitado reads it.
 */
export function AssistantSettingsCard({
  locale,
  workspace,
}: {
  locale: string;
  workspace: CurrentWorkspace;
}) {
  const t = useTranslations("assistant");
  const errors = useTranslations("errors");
  const id = useId();
  const [loaded, setLoaded] = useState<WorkspaceAssistant | null>(null);
  const [form, setForm] = useState<AssistantForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<SectionNotice | null>(null);
  const [issues, setIssues] = useState<string[]>([]);

  const read = useCallback(() => workspace.api.get<WorkspaceAssistant>("/assistant"), [workspace]);

  useEffect(() => {
    let active = true;
    read()
      .then((assistant) => {
        if (!active) return;
        setLoaded(assistant);
        setForm(formOf(assistant));
      })
      .catch(() => active && setMessage({ kind: "error", text: errors("internal_error") }));
    return () => {
      active = false;
    };
  }, [read, errors]);

  const header = <SectionHeader locale={locale} section="assistant" />;
  if (!loaded || !form) {
    return (
      <>
        {header}
        <SectionMessage message={message} />
        {message ? null : <LoadingSkeleton label={t("loading")} />}
      </>
    );
  }

  const canEdit = loaded.canEdit && workspace.canManage;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!loaded || !form) return;
    setBusy(true);
    setMessage(null);
    setIssues([]);
    try {
      const saved = await workspace.api.put<WorkspaceAssistant>("/assistant", {
        version: loaded.version,
        tone: form.tone,
        instructions: form.instructions,
        contacts: loaded.contacts,
      });
      setLoaded(saved);
      setForm(formOf(saved));
      setMessage({ kind: "success", text: t("saved") });
    } catch (cause) {
      const problem = problemOf(cause);
      if (problem?.code === "settings_changed") {
        // The newer version is kept for the next save; what the host typed stays.
        const fresh = await read().catch(() => null);
        if (fresh) setLoaded(fresh);
        setMessage({ kind: "error", text: t("conflict") });
      } else if (problem?.code === "instructions_invalid") {
        setIssues(Array.isArray(problem.issues) ? (problem.issues as string[]) : []);
        setMessage({ kind: "error", text: t("instructions.issuesIntro") });
      } else {
        setMessage({ kind: "error", text: errors("internal_error") });
      }
    } finally {
      setBusy(false);
    }
  }

  const instructions = loaded.instructions;
  const updatedOn = instructions
    ? new Date(instructions.updatedAt).toLocaleDateString(locale, { dateStyle: "medium" })
    : "";

  return (
    <>
      {header}
      <SectionMessage message={message} />
      <form onSubmit={(event) => void save(event)} noValidate>
        {canEdit ? null : <p className="muted">{t("readOnly")}</p>}
        <fieldset disabled={!canEdit || busy} className="card setting-fields">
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
                    checked={form.tone === option}
                    onChange={() => setForm({ ...form, tone: option })}
                  />
                  <span>{t(`tone.${option}`)}</span>
                </label>
              ))}
            </div>
            <p className="field-hint">{t(`tone.hint.${form.tone}`)}</p>
          </fieldset>

          <div className="field">
            <label htmlFor={`${id}-instructions`}>{t("instructions.label")}</label>
            <p className="field-hint" id={`${id}-instructions-hint`}>
              {t("instructions.body")}
            </p>
            <textarea
              id={`${id}-instructions`}
              rows={6}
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
            {instructions ? (
              <p className="field-hint">
                {instructions.updatedBy
                  ? t("instructions.updated", { date: updatedOn, name: instructions.updatedBy })
                  : t("instructions.updatedNoName", { date: updatedOn })}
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
        </fieldset>

        <p className="setting-note">
          {t("guideOnly")} {t("workspaceBody")}
        </p>
        {canEdit ? (
          <SaveBar>
            <button type="submit" className="button button-primary" disabled={busy}>
              {busy ? t("saving") : t("save")}
            </button>
          </SaveBar>
        ) : null}
      </form>
    </>
  );
}
