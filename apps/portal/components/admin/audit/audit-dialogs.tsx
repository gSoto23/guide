"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { AUDIT_NOTE_MAX } from "@guidesk/domain";
import { problemOf, problemString } from "@/lib/properties-api";
import { Modal } from "../../modal";

const OWN_PROBLEMS = new Set([
  "not_paused",
  "no_recipients",
  "purchase_cancelled",
  // Spec 033b.
  "total_changed",
  "same_total",
]);

/** The screen's own text for a refused audit write, or the generic error (FR-015, FR-023). */
export function useAuditProblemText(): (caught: unknown) => string {
  const t = useTranslations("admin.audit");
  const errors = useTranslations("errors");
  return (caught: unknown) => {
    const problem = problemOf(caught);
    const code = problem?.code ?? "internal_error";
    if (code === "already_reviewed" || code === "already_reversed") {
      return t(`problems.${code}`, { name: problemString(problem, "by") ?? t("someone") });
    }
    if (OWN_PROBLEMS.has(code)) return t(`problems.${code}` as "problems.not_paused");
    return errors.has(code) ? errors(code) : errors("internal_error");
  };
}

/**
 * A dialog that asks for one text of 1 to 500 characters: the note of «Marcar revisado» (FR-015,
 * FR-026), the question of «Pedir aclaración» (FR-023), or the reason of «Anular compra» and
 * «Revertir canje» (spec 033b). `onSubmit` throws when the API refuses.
 */
export function TextDialog({
  title,
  label,
  help,
  confirm,
  cancel,
  onSubmit,
  onCancel,
}: {
  title: string;
  label: string;
  help: string;
  confirm: string;
  cancel: string;
  onSubmit: (text: string) => Promise<void>;
  onCancel: () => void;
}) {
  const titleId = useId();
  const fieldId = useId();
  const helpId = useId();
  const problemText = useAuditProblemText();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await onSubmit(text.trim());
    } catch (caught) {
      setMessage(problemText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal titleId={titleId} onClose={onCancel} busy={busy}>
      <h2 id={titleId} tabIndex={-1}>
        {title}
      </h2>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <label htmlFor={fieldId}>{label}</label>
        <textarea
          id={fieldId}
          rows={4}
          required
          maxLength={AUDIT_NOTE_MAX}
          aria-describedby={helpId}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <p id={helpId} className="muted">
          {help}
        </p>
        {message ? (
          <p className="alert alert-error" role="alert">
            {message}
          </p>
        ) : null}
        <div className="actions">
          <button type="submit" className="button" disabled={busy || text.trim() === ""}>
            {confirm}
          </button>
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {cancel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
