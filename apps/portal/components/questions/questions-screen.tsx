"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type {
  HostQuestion,
  HostQuestionGroup,
  HostQuestionGroupPage,
  HostQuestionPage,
  PropertyList,
} from "@guidesk/contracts";
import { problemOf } from "@/lib/properties-api";
import { groupsUpTo } from "@/lib/question-groups";
import { useWorkspace } from "@/lib/use-workspace";
import { useConfirm } from "../confirm-dialog";
import { FilterBar } from "../filter-bar";
import { LoadingSkeleton } from "../loading-skeleton";
import { PageHeader } from "../shell/page-header";
import { QuestionCard } from "./question-card";
import { QuestionGroupCard } from "./question-group";

type Status = "pending" | "resolved";

/** A group's id in the list: its key, or its newest question for a question with no text. */
const groupId = (group: HostQuestionGroup) => group.key ?? group.traceIds[0] ?? "";

/** A group of one is that question, shown with the single-question card. */
const onlyQuestion = (group: HostQuestionGroup): HostQuestion => ({
  traceId: group.traceIds[0] ?? "",
  propertyId: group.houses[0]?.id ?? "",
  propertyName: group.houses[0]?.name ?? "",
  at: group.latestAt,
  text: group.text,
  reason: group.reason,
});

/**
 * Preguntas (spec 032a US4, screen H9; FR-021 to FR-027): the guest questions the chat could not
 * answer, «Pendientes» and «Resueltas», filtered by house, newest first. Pending questions with the
 * same text are one group with one answer (spec 035 R11, FR-032 to FR-034); groups can be ticked
 * and discarded together after one confirmation. Resolved ones stay one by one, 50 at a time.
 */
export function QuestionsScreen({ locale }: { locale: string }) {
  const t = useTranslations("questions");
  const workspace = useWorkspace();
  const ask = useConfirm();
  const filterId = useId();
  const [status, setStatus] = useState<Status>("pending");
  const [propertyId, setPropertyId] = useState<string | null>(null);
  const [houses, setHouses] = useState<{ id: string; name: string }[]>([]);
  const [groups, setGroups] = useState<HostQuestionGroupPage | null>(null);
  const [page, setPage] = useState<HostQuestionPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reload, setReload] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [bulkProblem, setBulkProblem] = useState<string | null>(null);
  // A single question answered or discarded here stays in place until the list reloads.
  const [settled, setSettled] = useState<Record<string, HostQuestion>>({});

  // Alerts and Analítica link here with `?propertyId=` (FR-021), and Inicio's «Responder» with the
  // newest question of a group, which opens with its form (spec 038 FR-013).
  const [asked, setAsked] = useState<string | null>(null);
  const seek = useRef<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setPropertyId(params.get("propertyId") ?? "");
    setAsked(params.get("question"));
    seek.current = params.get("question");
  }, []);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    workspace.api
      .get<PropertyList>("/properties?limit=100", controller.signal)
      .then((list) => setHouses(list.items.map(({ id, name }) => ({ id, name }))))
      .catch(() => undefined);
    return () => controller.abort();
  }, [workspace]);

  useEffect(() => {
    if (!workspace || propertyId === null) return;
    const controller = new AbortController();
    setFailed(false);
    setGroups(null);
    setPage(null);
    setSelected([]);
    setSettled({});
    const load =
      status === "pending"
        ? groupsUpTo(seek.current, (cursor) =>
            workspace.api.get<HostQuestionGroupPage>(
              query(status, propertyId, cursor),
              controller.signal,
            ),
          ).then((found) => {
            // Only the first list looks for it: a filter or a reload starts at the top again.
            seek.current = null;
            setGroups(found);
          })
        : workspace.api
            .get<HostQuestionPage>(query(status, propertyId), controller.signal)
            .then(setPage);
    load.catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [workspace, status, propertyId, reload]);

  async function more() {
    if (!workspace || propertyId === null) return;
    setLoadingMore(true);
    try {
      if (status === "pending" && groups?.next) {
        const next = await workspace.api.get<HostQuestionGroupPage>(
          query(status, propertyId, groups.next),
        );
        setGroups({ ...next, groups: [...groups.groups, ...next.groups] });
      } else if (page?.next) {
        const next = await workspace.api.get<HostQuestionPage>(
          query(status, propertyId, page.next),
        );
        setPage({ ...next, items: [...page.items, ...next.items] });
      }
    } catch {
      setFailed(true);
    }
    setLoadingMore(false);
  }

  /** A pending question answered or discarded on its own: the count drops at once. */
  const settle = (question: HostQuestion) => {
    setSettled((current) => ({ ...current, [question.traceId]: question }));
    // Settled questions leave the selection, so «Descartar» never sends a resolved one.
    const owner = groups?.groups.find((group) => group.traceIds.includes(question.traceId));
    if (owner) setSelected((current) => current.filter((id) => id !== groupId(owner)));
    setGroups((current) =>
      current
        ? { ...current, counts: { pending: Math.max(0, current.counts.pending - 1) } }
        : current,
    );
  };

  const done = (message: string) => {
    setNote(message);
    setReload((count) => count + 1);
  };

  const ticked = (groups?.groups ?? []).filter(
    (group) => selected.includes(groupId(group)) && !settled[group.traceIds[0] ?? ""],
  );
  const tickedQuestions = ticked.reduce((sum, group) => sum + group.count, 0);

  async function discardTicked() {
    if (!workspace || ticked.length === 0) return;
    const confirmed = await ask({
      title: t("bulk.confirmTitle", { count: tickedQuestions }),
      body: t("bulk.confirmBody"),
      action: t("discard"),
      danger: true,
    });
    if (!confirmed) return;
    setBusy(true);
    setBulkProblem(null);
    try {
      await workspace.api.post(
        "/questions/discard",
        { traceIds: ticked.flatMap((group) => group.traceIds) },
        { idempotent: true },
      );
      done(t("bulk.done", { count: tickedQuestions }));
    } catch (cause) {
      // Nothing was discarded (one call, all or none). Someone resolved one meanwhile: reload.
      if (problemOf(cause)?.code === "already_resolved") {
        setBulkProblem(t("bulk.alreadyResolved"));
        setReload((count) => count + 1);
      } else {
        setBulkProblem(t("bulk.failed"));
      }
    }
    setBusy(false);
  }

  if (!workspace) return <LoadingSkeleton label={t("loading")} />;
  const pendingCount = (status === "pending" ? groups : page)?.counts.pending ?? 0;
  const loaded = status === "pending" ? groups !== null : page !== null;
  const empty =
    status === "pending" ? groups?.groups.length === 0 : page !== null && page.items.length === 0;
  const pick = (group: HostQuestionGroup) => {
    const id = groupId(group);
    return (
      <label className="question-pick">
        <input
          type="checkbox"
          checked={selected.includes(id)}
          onChange={(event) => {
            setBulkProblem(null);
            setSelected((current) =>
              event.target.checked ? [...current, id] : current.filter((value) => value !== id),
            );
          }}
        />
        <span className="visually-hidden">
          {t("bulk.pick", { text: group.text ?? t("noText") })}
        </span>
      </label>
    );
  };
  return (
    <section aria-labelledby="questions-title">
      <PageHeader title={t("title")} titleId="questions-title" help={t("intro")} />
      <FilterBar label={t("filters")}>
        <div className="segmented" role="group" aria-label={t("statusLabel")}>
          {(["pending", "resolved"] as const).map((value) => (
            <button
              key={value}
              type="button"
              className="button"
              aria-pressed={status === value}
              onClick={() => {
                setNote(null);
                setStatus(value);
              }}
            >
              {value === "pending" ? t("pending", { count: pendingCount }) : t("resolved")}
            </button>
          ))}
        </div>
        <div className="field">
          <label htmlFor={filterId}>{t("filterProperty")}</label>
          <select
            id={filterId}
            value={propertyId ?? ""}
            onChange={(event) => setPropertyId(event.target.value)}
          >
            <option value="">{t("allProperties")}</option>
            {houses.map((house) => (
              <option key={house.id} value={house.id}>
                {house.name}
              </option>
            ))}
          </select>
        </div>
      </FilterBar>
      <p role="status" className={note ? "alert alert-success" : "visually-hidden"}>
        {note}
      </p>
      {failed ? (
        <p className="alert alert-error" role="alert">
          {t("loadFailed")}
        </p>
      ) : null}
      {!loaded && !failed ? <LoadingSkeleton label={t("loading")} /> : null}
      {empty ? (
        <p className="muted">{t(status === "pending" ? "emptyPending" : "emptyResolved")}</p>
      ) : null}
      {status === "pending" && bulkProblem ? (
        <p className="alert alert-error" role="alert">
          {bulkProblem}
        </p>
      ) : null}
      {status === "pending" && ticked.length > 0 ? (
        <div className="question-bulk" role="group" aria-label={t("bulk.label")}>
          <span>{t("bulk.selected", { count: ticked.length })}</span>
          <button
            type="button"
            className="button button-danger-quiet button-small"
            disabled={busy}
            onClick={() => void discardTicked()}
          >
            {t("discard")}
          </button>
          <button type="button" className="button-link" onClick={() => setSelected([])}>
            {t("bulk.clear")}
          </button>
        </div>
      ) : null}
      {status === "pending" && groups && groups.groups.length > 0 ? (
        <ul className="question-list row-list">
          {groups.groups.map((group) =>
            group.count === 1 ? (
              <QuestionCard
                key={groupId(group)}
                locale={locale}
                workspace={workspace}
                question={settled[group.traceIds[0] ?? ""] ?? onlyQuestion(group)}
                onResolved={settle}
                pick={settled[group.traceIds[0] ?? ""] ? undefined : pick(group)}
                opened={asked !== null && group.traceIds.includes(asked)}
              />
            ) : (
              <QuestionGroupCard
                key={groupId(group)}
                locale={locale}
                workspace={workspace}
                group={group}
                pick={pick(group)}
                onDone={done}
                opened={asked !== null && group.traceIds.includes(asked)}
              />
            ),
          )}
        </ul>
      ) : null}
      {status === "resolved" && page && page.items.length > 0 ? (
        <ul className="question-list row-list">
          {page.items.map((question) => (
            <QuestionCard
              key={question.traceId}
              locale={locale}
              workspace={workspace}
              question={question}
              onResolved={() => undefined}
            />
          ))}
        </ul>
      ) : null}
      {(status === "pending" ? groups?.next : page?.next) ? (
        <button
          type="button"
          className="button button-secondary"
          disabled={loadingMore}
          onClick={() => void more()}
        >
          {t("more")}
        </button>
      ) : null}
    </section>
  );
}

function query(status: Status, propertyId: string, cursor?: string): string {
  const params = new URLSearchParams({ status });
  if (status === "pending") params.set("grouped", "true");
  if (propertyId) params.set("propertyId", propertyId);
  if (cursor) params.set("cursor", cursor);
  return `/questions?${params.toString()}`;
}
