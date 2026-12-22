"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { GuideView, SectionWriteResult } from "@guidesk/contracts";
import { useServerRead, type ServerRead } from "@/lib/use-server-read";
import { useWorkspace } from "@/lib/use-workspace";
import { BlockEditor } from "./block-editor";
import { BlockList, FIXED_KIND } from "./block-list";
import { MoreMenu } from "./more-menu";

/** Loaded when the host opens it, so the builder keeps its initial JavaScript small (R12). */
const PublishDialog = dynamic(() => import("../publish-dialog"), { ssr: false });

/** Where the two panes sit side by side (research R1). */
const DESKTOP = "(min-width: 1024px)";

/**
 * The guide builder (spec 032b US1, screen H6, research R1): the block list and the open block's
 * editor, one guide read for both. Desktop shows both panes and opens «Bienvenida y check-in» when
 * no block is chosen; choosing one swaps the editor in place and updates the address. On a phone the
 * list and a block are separate pages. Invitados read only (FR-008).
 */
export function GuideBuilder({
  locale,
  propertyId,
  sectionId = null,
  restoredVersion = null,
  read = null,
}: {
  locale: string;
  propertyId: string;
  sectionId?: string | null;
  restoredVersion?: number | null;
  /** The server's first read (spec 042 FR-006). */
  read?: ServerRead<GuideView> | null;
}) {
  const t = useTranslations("guide");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const server = useServerRead(read, workspace?.workspaceId);
  const [view, setView] = useState<GuideView | null>(server.initial);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(sectionId);
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState<string | null>(
    restoredVersion ? t("versions.restored", { number: restoredVersion }) : null,
  );

  const refresh = useCallback(
    async (message?: string) => {
      if (!workspace) return;
      setView(await workspace.api.get<GuideView>(`/properties/${propertyId}/guide`));
      if (message) setNotice(message);
    },
    [workspace, propertyId],
  );

  useEffect(() => {
    if (!workspace) return;
    const given = server.take();
    if (given) {
      setView(given);
      return;
    }
    const controller = new AbortController();
    workspace.api
      .get<GuideView>(`/properties/${propertyId}/guide`, controller.signal)
      .then(setView)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [workspace, propertyId, server.take]);

  // While the draft is being prepared, look again every few seconds (feature 003 R16); reading the
  // listing from the builder starts a new draft too (spec 032b R5).
  const drafting = view?.draftState === "drafting";
  useEffect(() => {
    if (!drafting) return;
    const timer = setTimeout(() => void refresh().catch(() => undefined), 3000);
    return () => clearTimeout(timer);
  }, [drafting, view, refresh]);

  /** A block write's answer: the block and the guide's summary change, nothing else. */
  const onWrite = useCallback((result: SectionWriteResult) => {
    setView((current) =>
      current
        ? {
            ...current,
            completeness: result.guide.completeness,
            hasUnpublishedChanges: result.guide.hasUnpublishedChanges,
            sections: current.sections.map((section) =>
              section.id === result.section.id ? result.section : section,
            ),
          }
        : current,
    );
  }, []);

  if (!workspace) return null;
  if (failed) return <p className="alert alert-error">{errors("internal_error")}</p>;
  if (!view) return <p className="working">{t("loading")}</p>;

  const base = `/${locale}/properties/${propertyId}/guide`;
  const fixed = view.sections.find((section) => section.kind === FIXED_KIND);
  const open =
    view.sections.find((section) => section.id === openId) ?? fixed ?? view.sections[0] ?? null;

  /** On a desktop the editor swaps in place; a phone follows the link to the block's page. */
  function choose(id: string): boolean {
    if (!window.matchMedia(DESKTOP).matches) return false;
    setOpenId(id);
    window.history.replaceState(null, "", `${base}/sections/${id}`);
    return true;
  }

  return (
    <section className="builder-page" aria-labelledby="guide-title">
      <header className="page-header builder-header">
        <div className="page-header-text">
          <h1 id="guide-title">{t("builder.title", { name: view.propertyName })}</h1>
          <p className="page-header-help">
            {t("builder.completeness", { score: view.completeness })}
            {view.hasUnpublishedChanges
              ? ` · ${t("builder.unpublished")}`
              : view.status === "published"
                ? ` · ${t("builder.upToDate")}`
                : ""}
          </p>
        </div>
        <div className="builder-actions">
          <Link className="button button-secondary" href={`${base}/preview`}>
            {t("publish.preview")}
          </Link>
          {view.canEdit && (
            // Spec 035 R1: filled only while there is something to publish.
            <button
              type="button"
              className={
                view.status !== "published" || view.hasUnpublishedChanges
                  ? "button button-primary"
                  : "button button-secondary"
              }
              onClick={() => {
                setNotice(null);
                setPublishing(true);
              }}
            >
              {t("publish.open")}
            </button>
          )}
          <MoreMenu
            locale={locale}
            propertyId={propertyId}
            view={view}
            onUnpublished={() => refresh(t("publish.unpublished"))}
          />
        </div>
      </header>
      {publishing && (
        <PublishDialog
          locale={locale}
          propertyId={propertyId}
          view={view}
          onClose={() => setPublishing(false)}
          onChanged={refresh}
        />
      )}
      {notice && (
        <p className="alert alert-info" role="status">
          {notice}
        </p>
      )}
      {!view.canEdit && <p className="alert alert-info">{t("builder.readOnly")}</p>}
      {view.draftState === "drafting" && <p className="working">{t("drafting")}</p>}
      {view.draftState === "failed" && view.canEdit && (
        <p className="alert alert-info">{t("builder.draftFailed")}</p>
      )}
      {!view.setupReady && view.canEdit && (
        <p className="alert alert-info">{t("builder.notReady")}</p>
      )}

      <div className="builder" {...(openId !== null ? { "data-open": "" } : {})}>
        <BlockList
          locale={locale}
          propertyId={propertyId}
          view={view}
          openId={open?.id ?? null}
          onChoose={choose}
          onView={setView}
        />
        {open && (
          <BlockEditor
            key={open.id}
            locale={locale}
            propertyId={propertyId}
            view={view}
            section={open}
            onWrite={onWrite}
            onView={setView}
            onReload={() => refresh()}
          />
        )}
      </div>
    </section>
  );
}
