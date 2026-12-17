"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { AssistantTest } from "@guidesk/contracts";
import { wholeTimes } from "@guidesk/domain/time-text";
import { TEST_QUESTION_MAX } from "@/lib/assistant";
import { problemOf, problemString } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";

const POLL_MS = 1000;
const GIVE_UP_MS = 20_000;

interface Turn {
  key: number;
  question: string;
  answer: AssistantTest | null;
  failed: string | null;
}

/**
 * The preview's test chat (spec 032b FR-025 to FR-028, research R6): the host asks as a guest
 * would and sees the answer from the published guide as a chat bubble, with a chip for each block
 * it came from. Nothing reaches a guest, and a test is not a guest reply: the account has 30 a day
 * of its own. The run happens in the worker; the chat polls for each answer.
 */
export function TestChat({
  titleId,
  propertyId,
  language,
  published,
}: {
  /** The heading's id: the sheet names itself by it and focuses it. */
  titleId: string;
  propertyId: string;
  language: "es" | "en";
  published: boolean;
}) {
  const t = useTranslations("guide.testChat");
  const errors = useTranslations("errors");
  const format = useFormatter();
  const workspace = useWorkspace();
  const id = useId();
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [running, setRunning] = useState(false);
  const cancelled = useRef(false);
  const next = useRef(0);

  useEffect(() => {
    // Set on every mount: React's development double mount runs the cleanup once in between.
    cancelled.current = false;
    return () => {
      cancelled.current = true;
    };
  }, []);

  if (!workspace) return null;
  const base = `/properties/${propertyId}/assistant/tests`;

  function settle(key: number, change: Partial<Turn>) {
    setTurns((current) =>
      current.map((turn) => (turn.key === key ? { ...turn, ...change } : turn)),
    );
  }

  async function ask(event: FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!workspace || !text || running) return;
    const key = next.current++;
    setTurns((current) => [...current, { key, question: text, answer: null, failed: null }]);
    setQuestion("");
    setRunning(true);
    try {
      const { id: testId } = await workspace.api.post<{ id: string }>(base, {
        question: text,
        language,
      });
      const started = Date.now();
      while (!cancelled.current && Date.now() - started < GIVE_UP_MS) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        const current = await workspace.api.get<AssistantTest>(`${base}/${testId}`);
        if (current.status === "done") {
          settle(key, { answer: current });
          return;
        }
      }
      if (!cancelled.current) settle(key, { failed: t("timeout") });
    } catch (cause) {
      const problem = problemOf(cause);
      const reset = problemString(problem, "resetsAt");
      const resetsAt = reset ? new Date(reset) : null;
      settle(key, {
        failed:
          problem?.code === "tests_paused"
            ? t("paused", {
                time: resetsAt
                  ? wholeTimes(format.dateTime(resetsAt, { hour: "numeric", minute: "2-digit" }))
                  : "—",
              })
            : problem?.code === "guide_not_published"
              ? t("publishFirst")
              : errors("internal_error"),
      });
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="test-chat" aria-labelledby={titleId}>
      <h2 id={titleId} tabIndex={-1}>
        {t("title")}
      </h2>
      {!published ? (
        <p className="alert alert-info">{t("publishFirst")}</p>
      ) : (
        <>
          <p className="muted">{t("fromPublished")}</p>
          <ol className="chat-log" aria-live="polite">
            {turns.map((turn) => (
              <li key={turn.key} className="chat-turn">
                <p className="bubble bubble-question">{turn.question}</p>
                {turn.answer ? (
                  <div className="bubble bubble-answer">
                    <p>{turn.answer.reply || t("noReply")}</p>
                    {turn.answer.sections.length > 0 && (
                      <p className="chips">
                        {turn.answer.sections.map((section) => (
                          <span key={section.id} className="chip">
                            {t("source", { block: section.title })}
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                ) : turn.failed ? (
                  <p className="bubble bubble-answer bubble-failed" role="alert">
                    {turn.failed}
                  </p>
                ) : (
                  <p className="bubble bubble-answer working">{t("thinking")}</p>
                )}
              </li>
            ))}
          </ol>
          <form className="chat-form" onSubmit={(event) => void ask(event)} noValidate>
            <label htmlFor={`${id}-question`}>{t("label")}</label>
            <div className="input-row">
              <input
                id={`${id}-question`}
                value={question}
                maxLength={TEST_QUESTION_MAX}
                autoComplete="off"
                onChange={(event) => setQuestion(event.target.value)}
              />
              <button
                type="submit"
                className="button button-primary"
                disabled={running || !question.trim()}
              >
                {t("send")}
              </button>
            </div>
            <p className="field-hint">{t("notCounted")}</p>
          </form>
        </>
      )}
    </section>
  );
}
