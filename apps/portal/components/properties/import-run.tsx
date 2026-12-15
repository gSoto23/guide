"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { ImportItem, ImportItemList, ImportRun } from "@guidesk/contracts";
import { csvLanguage, useCsvIssueText } from "@/lib/csv";
import { workspacePath } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";

const POLL_MS = 2000;
/** Reason codes with their own message; anything else reads as an internal error. */
const REASONS = new Set([
  "plan_limit",
  "workspace_pending_deletion",
  "invalid_row",
  "not_selected",
  "internal",
]);

/**
 * A CSV import run (FR-029, FR-032, T099, T111): "Importing 12 of 40" while it runs, then each
 * row's result, the reason for failures and skips, each row's errors by column, and the error
 * file (FR-039, FR-042).
 */
export function ImportRunView({ locale, importRunId }: { locale: string; importRunId: string }) {
  const t = useTranslations("properties.imports");
  const errors = useTranslations("errors");
  const issueText = useCsvIssueText();
  const workspace = useWorkspace();
  const [run, setRun] = useState<ImportRun | null>(null);
  const [items, setItems] = useState<ImportItem[]>([]);
  const [failed, setFailed] = useState(false);
  const api = workspace?.api;
  const path = `/imports/${encodeURIComponent(importRunId)}`;

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!api) return null;
      const [next, list] = await Promise.all([
        api.get<ImportRun>(path, signal),
        api.get<ImportItemList>(`${path}/items`, signal),
      ]);
      setRun(next);
      setItems(list.items);
      return next;
    },
    [api, path],
  );

  useEffect(() => {
    if (!api) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      try {
        const next = await load(controller.signal);
        if (next?.status === "running") timer = setTimeout(tick, POLL_MS);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    };
    void tick();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [api, load]);

  if (!workspace) return <LoadingSkeleton label={t("loading")} />;
  if (!workspace.canManage) return <p className="muted">{t("notAllowed")}</p>;
  if (failed) return <p className="alert alert-error">{errors("not_found")}</p>;
  if (!run) return <LoadingSkeleton label={t("loading")} />;

  const running = run.status === "running";
  const showErrorFile = !running && items.some((item) => item.errors.length > 0);

  return (
    <>
      <p>
        <Link className="back-link" href={`/${locale}/properties`}>
          {t("back")}
        </Link>
      </p>
      <h1>{t("title")}</h1>
      {running ? (
        <p className="working" role="status" aria-live="polite">
          {t("progress", { processed: run.processed, total: run.total })}
        </p>
      ) : (
        <p
          className={`alert ${run.status === "failed" ? "alert-error" : "alert-info"}`}
          role="status"
        >
          {t(run.status === "failed" ? "finishedFailed" : "finished")}{" "}
          {run.status === "failed" ? null : t("laterInGuide")}
        </p>
      )}
      <dl className="facts-list">
        <dt>{t("counts.created")}</dt>
        <dd>{run.created}</dd>
        <dt>{t("counts.needsDetails")}</dt>
        <dd>{run.needsDetails}</dd>
        <dt>{t("counts.failed")}</dt>
        <dd>{run.failed}</dd>
        <dt>{t("counts.skipped")}</dt>
        <dd>{run.skipped}</dd>
      </dl>
      <ul className="property-list">
        {items.map((item) => (
          <li key={item.id} className="content-item">
            <div className="content-item-head">
              <h3>
                {item.rowNumber !== null ? (
                  <span className="muted">{t("row", { row: item.rowNumber })} · </span>
                ) : null}
                {item.propertyId ? (
                  <Link href={`/${locale}/properties/${item.propertyId}`}>{item.label}</Link>
                ) : (
                  item.label
                )}
              </h3>
              <span
                className={`badge ${
                  item.outcome === "failed"
                    ? "badge-danger"
                    : item.outcome === "skipped"
                      ? "badge-neutral"
                      : item.outcome === "pending"
                        ? ""
                        : "badge-success"
                }`}
              >
                {t(`outcomes.${item.outcome}`)}
              </span>
            </div>
            {item.reasonCode ? (
              <p className="muted">
                {t(`reasons.${REASONS.has(item.reasonCode) ? item.reasonCode : "internal"}`)}
              </p>
            ) : null}
            {item.errors.length > 0 ? (
              <ul className="issue-list">
                {item.errors.map((issue, index) => (
                  <li key={index}>{issueText(issue)}</li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
      {showErrorFile ? (
        <p>
          <a
            className="button button-secondary"
            href={workspacePath(
              workspace.workspaceId,
              `/imports/${encodeURIComponent(run.id)}/error-file?lang=${csvLanguage(locale)}`,
            )}
            download
          >
            {t("errorFile")}
          </a>
        </p>
      ) : null}
      {!running ? (
        <Link className="button button-secondary" href={`/${locale}/properties`}>
          {t("toProperties")}
        </Link>
      ) : null}
    </>
  );
}
