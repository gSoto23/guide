"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

/** Spec 026 (R14): a step is a title of at most 60 characters and a line of at most 160. */
const TITLE_LIMIT = 60;
const LINE_LIMIT = 160;

export interface StepFormProps {
  initial?: { title: string; line: string };
  onSave: (title: string, line: string) => Promise<void>;
  /** The save button's style: secondary while the guide editor's «Publicar» is filled (spec 035 FR-001). */
  saveClass?: string;
  onCancel: () => void;
}

/** Adds or edits one step of a block; loaded only when opened (Performance Budget). */
export function StepForm({
  initial,
  onSave,
  onCancel,
  saveClass = "button button-primary",
}: StepFormProps) {
  const t = useTranslations("guide.editor");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [line, setLine] = useState(initial?.line ?? "");
  const [saving, setSaving] = useState(false);
  const id = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(title.trim(), line.trim());
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <label htmlFor={`${id}-title`}>{t("stepTitle")}</label>
      <input
        id={`${id}-title`}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={TITLE_LIMIT}
        required
        aria-describedby={`${id}-title-left`}
      />
      <span className="field-hint" id={`${id}-title-left`}>
        {t("charactersLeft", { count: TITLE_LIMIT - title.length, limit: TITLE_LIMIT })}
      </span>
      <label htmlFor={`${id}-line`}>{t("stepLine")}</label>
      <textarea
        id={`${id}-line`}
        value={line}
        onChange={(event) => setLine(event.target.value)}
        maxLength={LINE_LIMIT}
        rows={2}
        aria-describedby={`${id}-line-left`}
      />
      <span className="field-hint" id={`${id}-line-left`}>
        {t("charactersLeft", { count: LINE_LIMIT - line.length, limit: LINE_LIMIT })}
      </span>
      <div className="actions">
        <button type="submit" className={saveClass} disabled={saving}>
          {t("saveStep")}
        </button>
        <button type="button" className="button button-secondary" onClick={onCancel}>
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}
