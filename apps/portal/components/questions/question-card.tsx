"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type {
  HostQuestion,
  HostQuestionDetail,
  QuestionSaveBody,
  QuestionSaveResult,
} from "@guidesk/contracts";
import { sectionTitle } from "@/lib/guide/labels";
import { formatMoment } from "@/lib/plan";
import { problemOf } from "@/lib/properties-api";
import type { CurrentWorkspace } from "@/lib/use-workspace";

const MAX_ANSWER = 2000;

/** Reason pills by meaning (UI plan §5.3): no guide information is neutral, the reply cap a warning. */
const REASON_CLASS: Record<HostQuestion["reason"], string> = {
  no_info: "badge badge-neutral",
  reply_cap: "badge badge-waiting",
};

/** The question's house, time, reason and, once resolved, how (FR-021, FR-026). */
export function QuestionSummary({ locale, question }: { locale: string; question: HostQuestion }) {
  const t = useTranslations("questions");
  return (
    <>
      <p className="question-text">{question.text ?? t("noText")}</p>
      <p className="question-meta muted">
        {question.propertyName} · {formatMoment(locale, question.at)}
      </p>
      <p className="question-meta">
        <span className={REASON_CLASS[question.reason]}>{t(`reason.${question.reason}`)}</span>
        {question.resolution ? (
          <span
            className={
              question.resolution.outcome === "saved"
                ? "badge badge-success"
                : "badge badge-neutral"
            }
          >
            {t(`outcome.${question.resolution.outcome}`)}
          </span>
        ) : null}
      </p>
      {question.resolution ? (
        <p className="muted">
          {question.resolution.by
            ? t("resolvedBy", {
                name: question.resolution.by,
                at: formatMoment(locale, question.resolution.at),
              })
            : t("resolvedAt", { at: formatMoment(locale, question.resolution.at) })}
        </p>
      ) : null}
    </>
  );
}

export type AnswerProblem =
  "contains_access_code" | "section_gone" | "not_ready" | "already_resolved" | "failed";

/** The form's problem for an API error code; anything unknown is «failed». */
export function answerProblem(code: string | undefined): AnswerProblem {
  switch (code) {
    case "already_resolved":
    case "contains_access_code":
    case "section_gone":
      return code;
    case "not_ready_to_publish":
      return "not_ready";
    default:
      return "failed";
  }
}

/** What the form offers: the blocks to pick from and what the account may do. */
type AnswerTarget = Pick<HostQuestionDetail, "blocks" | "hasUnpublishedChanges" | "canSave">;

/**
 * The answer form (FR-023 to FR-025a): a block of the house's guide and up to 2,000 characters.
 * With other unpublished changes it says so first, and offers «Guardar sin publicar»; a likely
 * access code asks before saving. Invitados see no save, only «Descartar». For a group asked in
 * several houses (spec 035 R11) the blocks are the template kinds, the answer goes into that block
 * in each house, and «Guardar sin publicar» is always offered.
 */
export function AnswerForm({
  locale,
  detail,
  busy,
  problem,
  onSave,
  onDiscard,
  onCancel,
  manyHouses = false,
}: {
  locale: string;
  detail: AnswerTarget;
  busy: boolean;
  problem: AnswerProblem | null;
  onSave: (body: QuestionSaveBody) => void;
  onDiscard: () => void;
  onCancel: () => void;
  manyHouses?: boolean;
}) {
  const t = useTranslations("questions");
  const guide = useTranslations("guide");
  const id = useId();
  const [sectionId, setSectionId] = useState(detail.blocks[0]?.id ?? "");
  const [text, setText] = useState("");
  // «Guardar igual» after the code warning repeats the host's own choice to publish or not.
  const [lastPublish, setLastPublish] = useState(true);
  const trimmed = text.trim();
  const ready = Boolean(sectionId) && trimmed.length > 0 && trimmed.length <= MAX_ANSWER;
  const save = (publish: boolean, confirmCodes = false) => {
    setLastPublish(publish);
    onSave({ sectionId, text: trimmed, publish, ...(confirmCodes ? { confirmCodes } : {}) });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready) save(true);
  };

  if (!detail.canSave) {
    return (
      <div className="actions">
        <p className="muted">{t("readOnly")}</p>
        <button
          type="button"
          className="button button-secondary"
          disabled={busy}
          onClick={onDiscard}
        >
          {t("discard")}
        </button>
      </div>
    );
  }

  const offerDraft = manyHouses || detail.hasUnpublishedChanges || problem === "not_ready";
  return (
    <form className="question-form" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor={`${id}-block`}>{t("block")}</label>
        <select
          id={`${id}-block`}
          value={sectionId}
          onChange={(event) => setSectionId(event.target.value)}
        >
          {detail.blocks.map((block) => (
            <option key={block.id} value={block.id}>
              {sectionTitle(guide, { kind: block.kind as "custom", title: block.title }, locale)}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${id}-text`}>{t("answer")}</label>
        <p className="field-hint" id={`${id}-hint`}>
          {t("answerHint", { used: trimmed.length, max: MAX_ANSWER })}
        </p>
        <textarea
          id={`${id}-text`}
          rows={4}
          maxLength={MAX_ANSWER}
          value={text}
          aria-describedby={`${id}-hint`}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      {manyHouses ? <p className="alert alert-info">{t("group.manyHouses")}</p> : null}
      {detail.hasUnpublishedChanges ? (
        <p className="alert alert-info">{t("otherChanges")}</p>
      ) : null}
      {problem ? (
        <div
          className={`alert ${problem === "contains_access_code" ? "alert-warning" : "alert-error"}`}
          role="alert"
        >
          <p>{t(`problems.${problem}`)}</p>
          {problem === "contains_access_code" ? (
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={() => save(lastPublish, true)}
            >
              {t("saveAnyway")}
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="actions">
        <button type="submit" className="button button-primary" disabled={busy || !ready}>
          {t("saveAndPublish")}
        </button>
        {offerDraft ? (
          <button
            type="button"
            className="button button-secondary"
            disabled={busy || !ready}
            onClick={() => save(false)}
          >
            {t("saveDraft")}
          </button>
        ) : null}
        <button type="button" className="button-link" disabled={busy} onClick={onDiscard}>
          {t("discard")}
        </button>
        <button type="button" className="button-link" disabled={busy} onClick={onCancel}>
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}

/**
 * Opens the card Inicio's «Responder» asked for (spec 038 FR-013), once: its form loads and the
 * card comes into view. An invitado, who can't answer, only gets the card in view.
 */
export function useOpenedCard(opened: boolean, open: () => void) {
  const card = useRef<HTMLLIElement>(null);
  const run = useRef(open);
  useEffect(() => {
    if (!opened) return;
    run.current();
    card.current?.scrollIntoView({ block: "center" });
  }, [opened]);
  return card;
}

/**
 * One question: closed, open with its form, saving, then saved or discarded (T028). On desktop it
 * is one row (spec 035 FR-031); `pick` is its checkbox for «Descartar» on several at once.
 */
export function QuestionCard({
  locale,
  workspace,
  question,
  onResolved,
  pick,
  opened = false,
}: {
  locale: string;
  workspace: CurrentWorkspace;
  question: HostQuestion;
  onResolved: (question: HostQuestion) => void;
  pick?: ReactNode;
  opened?: boolean;
}) {
  const t = useTranslations("questions");
  const [detail, setDetail] = useState<HostQuestionDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AnswerProblem | null>(null);
  // After a save: the block to link to, when the server's block list still has it.
  const [saved, setSaved] = useState<{ sectionId: string | null } | null>(null);
  const base = `/questions/${question.traceId}`;
  const pending = !question.resolution;

  async function open() {
    setBusy(true);
    setProblem(null);
    try {
      setDetail(await workspace.api.get<HostQuestionDetail>(base));
    } catch {
      setProblem("failed");
    }
    setBusy(false);
  }

  const card = useOpenedCard(opened, () => {
    if (workspace.canManage) void open();
  });

  const resolve = (outcome: "saved" | "discarded") =>
    onResolved({ ...question, resolution: { outcome, at: new Date().toISOString(), by: null } });

  async function act(run: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await run();
    } catch (cause) {
      const found = answerProblem(problemOf(cause)?.code);
      setProblem(found);
      if (found === "section_gone") await open();
    }
    setBusy(false);
  }

  const save = (body: QuestionSaveBody) =>
    act(async () => {
      await workspace.api.post<QuestionSaveResult>(`${base}/save`, body, { idempotent: true });
      // The link uses the server's own block id, never the form's value (CodeQL #31).
      const block = detail?.blocks.find((candidate) => candidate.id === body.sectionId);
      setSaved({ sectionId: block?.id ?? null });
      resolve("saved");
    });
  const discard = () =>
    act(async () => {
      await workspace.api.post(`${base}/discard`, undefined, { idempotent: true });
      resolve("discarded");
    });

  return (
    <li className="card question-card" ref={card}>
      {pick}
      <div className="row-main">
        <QuestionSummary locale={locale} question={question} />
      </div>
      {saved ? (
        <p role="status">
          {t("savedNote")}
          {saved.sectionId ? (
            <>
              {" "}
              <Link
                href={`/${locale}/properties/${encodeURIComponent(question.propertyId)}/guide/sections/${encodeURIComponent(saved.sectionId)}`}
              >
                {t("openBlock")}
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      {pending && detail ? (
        <AnswerForm
          locale={locale}
          detail={detail}
          busy={busy}
          problem={problem}
          onSave={(body) => void save(body)}
          onDiscard={() => void discard()}
          onCancel={() => {
            setDetail(null);
            setProblem(null);
          }}
        />
      ) : null}
      {pending && !detail ? (
        <div className="actions row-actions">
          {/* FR-025a: invitados don't answer into the guide; they may discard. */}
          {workspace.canManage ? (
            // Spec 035 R1: a row action is secondary; only the open answer form has a filled one.
            <button
              type="button"
              className="button button-secondary button-small"
              disabled={busy}
              onClick={() => void open()}
            >
              {t("answerOpen")}
            </button>
          ) : null}
          <button
            type="button"
            className="button-link"
            disabled={busy}
            onClick={() => void discard()}
          >
            {t("discard")}
          </button>
        </div>
      ) : null}
      {problem && !detail ? (
        <p className="alert alert-error" role="alert">
          {t(`problems.${problem}`)}
        </p>
      ) : null}
    </li>
  );
}
