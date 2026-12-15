"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { HostQuestion, HostQuestionPage, PropertyList } from "@guidesk/contracts";
import { useWorkspace } from "@/lib/use-workspace";
import { FilterBar } from "../filter-bar";
import { LoadingSkeleton } from "../loading-skeleton";
import { PageHeader } from "../shell/page-header";
import { QuestionCard } from "./question-card";

type Status = "pending" | "resolved";

/**
 * Preguntas (spec 032a US4, screen H9; FR-021 to FR-027): the guest questions the chat could not
 * answer, «Pendientes» and «Resueltas», filtered by house, newest first, 50 at a time. A pending
 * card opens a form that adds the answer to the guide, or discards the question.
 */
export function QuestionsScreen({ locale }: { locale: string }) {
  const t = useTranslations("questions");
  const workspace = useWorkspace();
  const filterId = useId();
  const [status, setStatus] = useState<Status>("pending");
  const [propertyId, setPropertyId] = useState<string | null>(null);
  const [houses, setHouses] = useState<{ id: string; name: string }[]>([]);
  const [page, setPage] = useState<HostQuestionPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  // Alerts and Analítica link here with `?propertyId=` (FR-021).
  useEffect(() => {
    setPropertyId(new URLSearchParams(window.location.search).get("propertyId") ?? "");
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
    setPage(null);
    workspace.api
      .get<HostQuestionPage>(query(status, propertyId), controller.signal)
      .then(setPage)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [workspace, status, propertyId]);

  async function more() {
    if (!workspace || !page?.next || propertyId === null) return;
    setLoadingMore(true);
    try {
      const next = await workspace.api.get<HostQuestionPage>(query(status, propertyId, page.next));
      setPage({ ...next, items: [...page.items, ...next.items] });
    } catch {
      setFailed(true);
    }
    setLoadingMore(false);
  }

  /** A resolved card stays in place until the list reloads; the count drops at once. */
  const resolved = (question: HostQuestion) =>
    setPage((current) =>
      current
        ? {
            ...current,
            counts: { pending: Math.max(0, current.counts.pending - 1) },
            items: current.items.map((item) =>
              item.traceId === question.traceId ? question : item,
            ),
          }
        : current,
    );

  if (!workspace) return <LoadingSkeleton label={t("loading")} />;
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
              onClick={() => setStatus(value)}
            >
              {value === "pending"
                ? t("pending", { count: page?.counts.pending ?? 0 })
                : t("resolved")}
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
      {failed ? (
        <p className="alert alert-error" role="alert">
          {t("loadFailed")}
        </p>
      ) : null}
      {!page && !failed ? <LoadingSkeleton label={t("loading")} /> : null}
      {page && page.items.length === 0 ? (
        <p className="muted">{t(status === "pending" ? "emptyPending" : "emptyResolved")}</p>
      ) : null}
      {page && page.items.length > 0 ? (
        <ul className="question-list">
          {page.items.map((question) => (
            <QuestionCard
              key={question.traceId}
              locale={locale}
              workspace={workspace}
              question={question}
              onResolved={resolved}
            />
          ))}
        </ul>
      ) : null}
      {page?.next ? (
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
  if (propertyId) params.set("propertyId", propertyId);
  if (cursor) params.set("cursor", cursor);
  return `/questions?${params.toString()}`;
}
