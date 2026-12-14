"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type {
  CodeWarning,
  GuideDocument,
  GuideView,
  ItemView,
  MediaView,
  Recommendation,
  SectionView,
  SectionWriteResult,
} from "@guidesk/contracts";
import { aiHelpLimit } from "@/lib/guide/ai-help";
import { createWriteQueue } from "@/lib/guide/autosave";
import { paragraphs } from "@/lib/guide/docs";
import { sectionTitle } from "@/lib/guide/labels";
import { problemOf } from "@/lib/properties-api";
import { useOnline } from "@/lib/use-online";
import { useStepUp } from "@/lib/use-step-up";
import { inOrder, useSortable } from "@/lib/use-sortable";
import { useWorkspace } from "@/lib/use-workspace";
import { ItemCard, type ItemActions } from "../item-card";
import { AddToBlock, CoverUpload } from "./add-to-block";
import { FIXED_KIND } from "./block-list";

/** Blocks where a photo answers guests' questions better than text (feature 016 FR-011). */
const PHOTO_PROMPT_KINDS = ["arrival", "parking", "wifi", "appliances", "checkout"] as const;

// Opened only when adding a recommendation or a step (research R12).
const RecommendationForm = dynamic(
  () => import("../recommendation-form").then((m) => m.RecommendationForm),
  { ssr: false },
);
const StepForm = dynamic(() => import("../step-form").then((m) => m.StepForm), { ssr: false });

/** Thrown inside a write when the host closes the step-up dialog; not an error to show. */
const CANCELLED = Symbol("cancelled");

/**
 * The open block's editor (spec 032b FR-005, FR-006): the background photo, the name, the items
 * through today's item editors, «Agregar al bloque», approval, hiding and deleting. Every write
 * carries the block's revision and runs one at a time; a conflict offers a reload and keeps the
 * host's text on the device (feature 003 FR-012).
 */
export function BlockEditor({
  locale,
  propertyId,
  view,
  section,
  onWrite,
  onView,
  onReload,
}: {
  locale: string;
  propertyId: string;
  view: GuideView;
  section: SectionView;
  onWrite: (result: SectionWriteResult) => void;
  onView: (view: GuideView) => void;
  onReload: () => Promise<void>;
}) {
  const t = useTranslations("guide");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const online = useOnline();
  const { run: withStepUp, dialog } = useStepUp();
  const enqueue = useMemo(() => createWriteQueue(), []);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [addingRecommendation, setAddingRecommendation] = useState(false);
  const canEdit = view.canEdit;
  const fixed = section.kind === FIXED_KIND;
  // «Bienvenida y check-in» opens with «Pasos» ready to fill (FR-006).
  const [addingStep, setAddingStep] = useState(
    canEdit && fixed && !section.items.some((item) => item.kind === "step"),
  );
  const [name, setName] = useState(sectionTitle(t, section, locale));
  /** The code warning of the item just created, shown on its card at once (FR-019). */
  const [created, setCreated] = useState<{ itemId: string; warnings: CodeWarning[] } | null>(null);
  /** The latest revision the editor knows, read by queued writes (FR-012). */
  const revisionRef = useRef(section.revision);
  const language = view.mainLanguage;
  const base = `/properties/${propertyId}/guide`;
  const sectionPath = `${base}/sections/${section.id}`;

  // A reload after a conflict brings the block's current revision.
  useEffect(() => {
    revisionRef.current = section.revision;
  }, [section.revision]);

  /** Runs one block write with the latest revision and hands the answer to the builder. */
  const write = useCallback(
    async (
      run: (revision: number) => Promise<SectionWriteResult>,
    ): Promise<SectionWriteResult | null> => {
      setError(null);
      try {
        const result = await enqueue(async () => {
          const answer = await run(revisionRef.current);
          revisionRef.current = answer.section.revision;
          return answer;
        });
        onWrite(result);
        return result;
      } catch (caught) {
        if (caught === CANCELLED) return null;
        const code = problemOf(caught)?.code ?? "internal_error";
        if (code === "section_changed") setConflict(true);
        else setError(errors.has(code) ? errors(code) : errors("internal_error"));
        throw caught;
      }
    },
    [enqueue, errors, onWrite],
  );

  const actions: ItemActions = useMemo(
    () => ({
      save: async (item, body) => {
        const result = await write((revision) =>
          workspace!.api.patch<SectionWriteResult>(`${base}/items/${item.id}`, {
            revision,
            language,
            ...body,
          }),
        );
        return result?.warnings ?? [];
      },
      approve: async (item) => {
        await write((revision) =>
          workspace!.api.post<SectionWriteResult>(`${base}/items/${item.id}/approve`, { revision }),
        );
      },
      moveToLocked: async (item, warning) => {
        const result = await write(async (revision) => {
          const answer = await withStepUp(() =>
            workspace!.api.post<SectionWriteResult>(
              `${base}/items/${item.id}/move-to-locked-field`,
              {
                revision,
                language: warning.language,
                blockIndex: warning.blockIndex,
                kind: warning.kind,
              },
            ),
          );
          if (!answer) throw CANCELLED;
          return answer;
        }).catch(() => null);
        if (!result) return false;
        // The new protected field joins the guide's list, so its label shows in the item.
        await onReload();
        return true;
      },
      remove: async (item) => {
        await write((revision) =>
          workspace!.api.delete<SectionWriteResult>(`${base}/items/${item.id}`, { revision }),
        );
      },
    }),
    [write, workspace, base, language, withStepUp, onReload],
  );

  // Feature 022 FR-007: the block's own items are ordered by dragging or with the keyboard;
  // shared content keeps its places. One write per drop.
  const ownIds = useMemo(
    () => section.items.filter((item) => item.sharedBlockId === null).map((item) => item.id),
    [section],
  );
  const reorder = useCallback(
    (itemIds: string[]) =>
      write((revision) =>
        workspace!.api.put<SectionWriteResult>(`${sectionPath}/items/order`, {
          revision,
          itemIds,
        }),
      ),
    [write, workspace, sectionPath],
  );
  const sortMessages = useMemo(
    () => ({
      movedTo: (position: number, total: number) => t("editor.movedTo", { position, total }),
      cancelled: t("editor.moveCancelled"),
    }),
    [t],
  );
  const sortable = useSortable({
    ids: ownIds,
    disabled: !canEdit || !online,
    onMove: reorder,
    messages: sortMessages,
  });

  if (!workspace) return null;

  const title = sectionTitle(t, section, locale);
  const own = section.items.filter((item) => item.sharedBlockId === null);
  const missing = section.hidden
    ? []
    : view.missingTopics.filter((topic) => topic.sectionKind === section.kind);
  const cover = section.cover?.urls.large ?? section.cover?.urls.small ?? null;
  // Topic IDs hold a dot, so their names are read from the raw messages.
  const topicNames = t.raw("topics") as Record<string, { name: string } | undefined>;

  function post(body: object) {
    return write((revision) =>
      workspace!.api.post<SectionWriteResult>(
        `${sectionPath}/items`,
        { revision, language, ...body },
        { idempotent: true },
      ),
    );
  }

  async function addMedia(media: MediaView, fileName: string) {
    // Spec 026: a PDF starts with its file's name as the title, which the host can change.
    const doc =
      media.kind === "document"
        ? paragraphs(
            fileName
              .replace(/\.pdf$/i, "")
              .trim()
              .slice(0, 80) || t("editor.documentDefault"),
          )
        : undefined;
    await post({ kind: media.kind, mediaId: media.id, ...(doc ? { doc } : {}) }).catch(
      () => undefined,
    );
  }

  // write() shows a failure; the form then stays open with the host's text.
  async function addStep(stepTitle: string, line: string) {
    const result = await post({ kind: "step", doc: paragraphs(stepTitle, line) }).catch(() => null);
    if (!result) return;
    // A step that holds a code warns on its first save, as an edit does (spec 026 US4).
    if (result.item && result.warnings.length > 0) {
      setCreated({ itemId: result.item.id, warnings: result.warnings });
    }
    setAddingStep(false);
  }

  async function addRecommendation(recommendation: Recommendation, tip: string) {
    const doc: GuideDocument = tip
      ? { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: tip }] }] }
      : { type: "doc", content: [] };
    const result = await post({ kind: "recommendation", recommendation, doc }).catch(() => null);
    if (result) setAddingRecommendation(false);
  }

  function patch(body: object) {
    return write((revision) =>
      workspace!.api.patch<SectionWriteResult>(sectionPath, { revision, ...body }),
    ).catch(() => undefined);
  }

  function rename(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || name.trim() === title) return;
    void patch({ title: { ...(section.title ?? {}), [language]: name.trim() } });
  }

  /** Marks a topic as not applying to this house; it stays until removed (feature 003 FR-032). */
  async function markTopic(topicId: string) {
    setError(null);
    try {
      onView(
        await workspace!.api.put<GuideView>(`${base}/topics/${topicId}`, {
          mark: "not_applicable",
        }),
      );
    } catch {
      setError(errors("internal_error"));
    }
  }

  async function redraft() {
    try {
      await workspace!.api.post(`${sectionPath}/redraft`);
      setNotice(t("editor.redraftQueued"));
    } catch (caught) {
      const problem = problemOf(caught);
      const limit = aiHelpLimit(problem, locale);
      const code = problem?.code ?? "internal_error";
      setError(
        limit
          ? t("aiHelpLimit", limit)
          : errors.has(code)
            ? errors(code)
            : errors("internal_error"),
      );
    }
  }

  async function deleteBlock() {
    if (!window.confirm(t("builder.deleteConfirm"))) return;
    setError(null);
    try {
      await workspace!.api.delete(sectionPath);
      window.location.assign(`/${locale}${base}`);
    } catch {
      setError(errors("internal_error"));
    }
  }

  return (
    <section className="block-editor" aria-labelledby="block-title">
      {dialog}
      <p className="block-back">
        <Link className="back-link" href={`/${locale}${base}`}>
          {t("builder.backToBlocks")}
        </Link>
      </p>
      <div className="block-cover">
        {cover ? (
          // A signed URL that expires, shown as a plain image.
          <img src={cover} alt="" width={800} height={450} />
        ) : (
          <span className="block-cover-empty" aria-hidden="true" />
        )}
        {canEdit && (
          <div className="block-cover-actions">
            <CoverUpload
              propertyId={propertyId}
              label={cover ? t("builder.changePhoto") : t("builder.addPhoto")}
              disabled={!online}
              onReady={async (media) => {
                await patch({ coverMediaId: media.id });
              }}
            />
            {cover && (
              <button
                type="button"
                className="button button-quiet"
                onClick={() => void patch({ coverMediaId: null })}
                disabled={!online}
              >
                {t("builder.removePhoto")}
              </button>
            )}
          </div>
        )}
      </div>

      {canEdit && section.kind === "custom" ? (
        <form className="block-name" onSubmit={rename}>
          <label htmlFor="block-name">{t("builder.name")}</label>
          <div className="input-row">
            <input
              id="block-name"
              value={name}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              onBlur={rename}
              required
            />
          </div>
          <h2 id="block-title" className="visually-hidden">
            {title}
          </h2>
        </form>
      ) : (
        <h2 id="block-title" className="block-title">
          {title}
        </h2>
      )}
      <p className="muted">
        {t(`status.${section.status}`)}
        {section.completeness !== null && ` · ${section.completeness} %`}
      </p>
      {fixed && (
        <p className="block-house-data">
          {t("builder.houseDataHint")}{" "}
          <Link href={`/${locale}/properties/${propertyId}/details`}>
            {t("builder.editHouseData")}
          </Link>
        </p>
      )}
      {section.hidden && <p className="alert alert-info">{t("builder.hiddenNotice")}</p>}
      {conflict && (
        <div className="alert alert-error" role="alert">
          {t("editor.conflict")}{" "}
          <button
            type="button"
            className="button button-secondary"
            onClick={() => {
              setConflict(false);
              void onReload();
            }}
          >
            {t("editor.reload")}
          </button>
        </div>
      )}
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p className="alert alert-info">{notice}</p>}
      {!online && canEdit && <p className="alert alert-info">{t("editor.offline")}</p>}

      {missing.length > 0 && (
        <div className="block-missing">
          <h3>{t("builder.missingTitle")}</h3>
          <ul className="issue-list">
            {missing.map((topic) => (
              <li key={topic.topicId} className="checklist-row">
                <span className="topic-name">
                  {topicNames[topic.topicId]?.name ?? topic.topicId}
                </span>
                {canEdit && (
                  <span className="actions">
                    {/* A full page load, so the interview's microphone policy applies (FR-037). */}
                    <a
                      className="button-link"
                      href={`/${locale}${base}/interview?section=${topic.sectionKind}`}
                    >
                      {t("interview.answerInInterview")}
                    </a>
                    <button
                      type="button"
                      className="button-link"
                      onClick={() => void markTopic(topic.topicId)}
                    >
                      {t("interview.notApplicable")}
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {canEdit && <p className="field-hint">{t("keepCodesOut")}</p>}
      {section.items.length === 0 ? (
        <p>{t("builder.emptyBlock")}</p>
      ) : (
        <>
          {canEdit && own.length > 1 && (
            <p id="drag-help" className="visually-hidden">
              {t("editor.dragHelp")}
            </p>
          )}
          <p className="visually-hidden" aria-live="polite">
            {sortable.announcement}
          </p>
          <ul className="content-list" aria-label={title}>
            {inOrder(section.items, (item) => item.sharedBlockId === null, sortable.order).map(
              (item: ItemView) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  view={view}
                  language={language}
                  canEdit={canEdit}
                  locale={locale}
                  propertyId={propertyId}
                  actions={actions}
                  {...(created?.itemId === item.id ? { initialWarnings: created.warnings } : {})}
                  {...(own.length > 1 && item.sharedBlockId === null
                    ? {
                        handle: sortable.handleProps(item.id),
                        itemRef: sortable.itemRef(item.id),
                        dragging: sortable.draggingId === item.id,
                      }
                    : {})}
                />
              ),
            )}
          </ul>
        </>
      )}

      {canEdit &&
        PHOTO_PROMPT_KINDS.includes(section.kind as (typeof PHOTO_PROMPT_KINDS)[number]) &&
        !section.items.some((item) => item.kind === "image") && (
          // Feature 016 FR-011: suggest the photo that answers questions best in this block.
          <p className="photo-prompt" role="note">
            {/* The camera icon is drawn in CSS, which keeps the builder's JavaScript small. */}
            <span className="section-icon photo-prompt-icon" aria-hidden="true" />
            <span>{t(`photoPrompt.${section.kind}`)}</span>
          </p>
        )}

      {canEdit && (
        <>
          {addingStep && <StepForm onSave={addStep} onCancel={() => setAddingStep(false)} />}
          {addingRecommendation && (
            <RecommendationForm
              onSave={addRecommendation}
              onCancel={() => setAddingRecommendation(false)}
            />
          )}
          <AddToBlock
            propertyId={propertyId}
            recommendations={section.kind === "local_recommendations"}
            disabled={!online}
            onText={() =>
              void post({ kind: "text", doc: { type: "doc", content: [] } }).catch(() => undefined)
            }
            onMedia={addMedia}
            onStep={() => setAddingStep(true)}
            onRecommendation={() => setAddingRecommendation(true)}
          />

          <div className="actions block-actions">
            {section.items.some((item) => !item.reviewed) && (
              <button
                type="button"
                className="button button-primary"
                onClick={() =>
                  void write((revision) =>
                    workspace.api.post<SectionWriteResult>(`${sectionPath}/approve`, { revision }),
                  ).catch(() => undefined)
                }
              >
                {t("editor.approveAll")}
              </button>
            )}
            {section.kind !== "custom" && (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => void redraft()}
              >
                {t("editor.redraft")}
              </button>
            )}
            {section.kind !== "custom" && !fixed && (
              <button
                type="button"
                className="button button-quiet"
                onClick={() => void patch({ hidden: !section.hidden })}
              >
                {section.hidden ? t("builder.show") : t("builder.hide")}
              </button>
            )}
            {section.kind === "custom" && (
              <button
                type="button"
                className="button button-danger"
                onClick={() => void deleteBlock()}
              >
                {t("builder.deleteBlock")}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
