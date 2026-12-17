"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type {
  HostQuestionDetail,
  HostQuestionGroup,
  QuestionGroupAnswerBody,
  QuestionGroupAnswerResult,
  QuestionSaveBody,
} from "@guidesk/contracts";
import { DEFAULT_SECTION_KIND_VALUES } from "@guidesk/contracts/values";
import { formatMoment } from "@/lib/plan";
import { problemOf } from "@/lib/properties-api";
import type { CurrentWorkspace } from "@/lib/use-workspace";
import { useConfirm } from "../confirm-dialog";
import { AnswerForm, answerProblem, useOpenedCard, type AnswerProblem } from "./question-card";

/** The template blocks every house has, for a group asked in several houses. */
const KIND_BLOCKS = DEFAULT_SECTION_KIND_VALUES.map((kind) => ({ id: kind, kind, title: null }));

/**
 * A group of the same question asked more than once (spec 035 R11, FR-032 to FR-034): the text,
 * «10 veces · 3 casas», one «Responder» that adds the answer to each house's guide, and
 * «Descartar» for all of them after one confirmation. `onDone` reports the outcome to the list,
 * which reloads.
 */
export function QuestionGroupCard({
  locale,
  workspace,
  group,
  pick,
  onDone,
  opened = false,
}: {
  locale: string;
  workspace: CurrentWorkspace;
  group: HostQuestionGroup;
  pick?: ReactNode;
  onDone: (message: string) => void;
  opened?: boolean;
}) {
  const t = useTranslations("questions");
  const ask = useConfirm();
  const [form, setForm] = useState<Pick<
    HostQuestionDetail,
    "blocks" | "hasUnpublishedChanges" | "canSave"
  > | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AnswerProblem | null>(null);
  const manyHouses = group.houses.length > 1;

  async function open() {
    setBusy(true);
    setProblem(null);
    try {
      // One house: its own blocks, custom ones included. Several: the template kinds.
      setForm(
        manyHouses
          ? { blocks: KIND_BLOCKS, hasUnpublishedChanges: false, canSave: workspace.canManage }
          : await workspace.api.get<HostQuestionDetail>(
              `/questions/${encodeURIComponent(group.traceIds[0] ?? "")}`,
            ),
      );
    } catch {
      setProblem("failed");
    }
    setBusy(false);
  }

  const card = useOpenedCard(opened, () => {
    if (workspace.canManage) void open();
  });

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
      const target = manyHouses
        ? { sectionKind: body.sectionId as QuestionGroupAnswerBody["sectionKind"] }
        : { sectionId: body.sectionId };
      const result = await workspace.api.post<QuestionGroupAnswerResult>(
        "/questions/groups/answer",
        {
          traceIds: group.traceIds,
          ...target,
          text: body.text,
          publish: body.publish,
          ...(body.confirmCodes ? { confirmCodes: true } : {}),
        },
        { idempotent: true },
      );
      const skipped = group.houses
        .filter((house) => result.skipped.some((entry) => entry.propertyId === house.id))
        .map((house) => house.name);
      onDone(
        [
          t("group.saved", { count: result.saved.length }),
          skipped.length > 0 ? t("group.skipped", { houses: skipped.join(", ") }) : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
    });

  const discard = async () => {
    const confirmed = await ask({
      title: t("bulk.confirmTitle", { count: group.count }),
      body: t("bulk.confirmBody"),
      action: t("discard"),
      danger: true,
    });
    if (!confirmed) return;
    await act(async () => {
      await workspace.api.post(
        "/questions/discard",
        { traceIds: group.traceIds },
        { idempotent: true },
      );
      onDone(t("bulk.done", { count: group.count }));
    });
  };

  return (
    <li className="card question-card question-group" ref={card}>
      {pick}
      <div className="row-main">
        <p className="question-text">{group.text ?? t("noText")}</p>
        <p className="question-meta">
          <strong>{t("group.meta", { count: group.count, houses: group.houses.length })}</strong>
        </p>
        <p className="question-meta muted">
          {group.houses.map((house) => house.name).join(", ")} ·{" "}
          {t("group.latest", { at: formatMoment(locale, group.latestAt) })}
        </p>
      </div>
      {form ? (
        <AnswerForm
          locale={locale}
          detail={form}
          busy={busy}
          problem={problem}
          manyHouses={manyHouses}
          onSave={(body) => void save(body)}
          onDiscard={() => void discard()}
          onCancel={() => {
            setForm(null);
            setProblem(null);
          }}
        />
      ) : (
        <div className="actions row-actions">
          {workspace.canManage ? (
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
      )}
      {problem && !form ? (
        <p className="alert alert-error" role="alert">
          {t(`problems.${problem}`)}
        </p>
      ) : null}
    </li>
  );
}
