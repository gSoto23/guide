"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type {
  CodeWarning,
  GuideDocument,
  GuideView,
  ItemView,
  Recommendation,
} from "@guidesk/contracts";
import { GuideDocumentView, type RenderableDocument } from "@guidesk/ui";
import {
  AUTOSAVE_DELAY_MS,
  clearLocalDraft,
  draftKey,
  readLocalDraft,
  saveLocalDraft,
} from "@/lib/guide/autosave";
import { paragraphs, paragraphTexts } from "@/lib/guide/docs";
import { sourceLabel } from "@/lib/guide/labels";
import { formButtonClass } from "@/lib/guide/publish";
import { useOnline } from "@/lib/use-online";
import type { SortableHandleProps } from "@/lib/use-sortable";
import type { TextItemEditorProps } from "./text-item-editor";
import { useConfirm } from "@/components/confirm-dialog";

// Opened only when adding or editing a recommendation (Performance Budget, 150 KB per route).
const RecommendationForm = dynamic(
  () => import("./recommendation-form").then((m) => m.RecommendationForm),
  { ssr: false },
);

// Spec 026: steps edit in a small form, and a step's photo uploads like any photo, on demand.
const StepForm = dynamic(() => import("./step-form").then((m) => m.StepForm), { ssr: false });
const MediaUploadButton = dynamic(() => import("./media-upload").then((m) => m.MediaUploadButton), {
  ssr: false,
});

/** Loaded only when a section is open, so the editor never weighs on the guide pages (research R3). */
const TextItemEditor = dynamic<TextItemEditorProps>(() => import("./text-item-editor"), {
  ssr: false,
  loading: () => <div className="guide-editor-content" aria-busy="true" />,
});

export interface ItemActions {
  save: (
    item: ItemView,
    body: {
      doc?: GuideDocument;
      recommendation?: Recommendation;
      keepCodeWarning?: boolean;
      /** Spec 026: a step's photo, or null to remove it. */
      mediaId?: string | null;
    },
  ) => Promise<CodeWarning[]>;
  approve: (item: ItemView) => Promise<void>;
  /** Moves a block that looks like a code into a new locked field (FR-019, US2). */
  moveToLocked: (item: ItemView, warning: CodeWarning) => Promise<boolean>;
  remove: (item: ItemView) => Promise<void>;
}

function plainOf(doc: GuideDocument | null | undefined): string {
  return paragraphTexts(doc).join("\n");
}

/** «1,2 MB» or «48 KB» in the portal's language. */
function fileSize(bytes: number, locale: string): string {
  const format = new Intl.NumberFormat(locale === "es" ? "es-CR" : "en-US", {
    maximumFractionDigits: 1,
  });
  const megabytes = bytes / (1024 * 1024);
  return megabytes >= 1
    ? `${format.format(megabytes)} MB`
    : `${format.format(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

/**
 * One item of a section (FR-005, FR-008, FR-013, FR-014): its source label and review state, its
 * content in the editing language, and its actions. Text saves itself 1 second after typing stops;
 * unsent text stays on the device (FR-011, FR-070).
 */
export function ItemCard({
  item,
  view,
  language,
  canEdit,
  locale,
  propertyId,
  actions,
  handle,
  itemRef,
  dragging = false,
  initialWarnings,
  added = false,
  onAdded,
}: {
  item: ItemView;
  view: GuideView;
  language: "es" | "en";
  canEdit: boolean;
  locale: string;
  propertyId: string;
  actions: ItemActions;
  /** Feature 022 FR-007: the drag handle's behavior, for items the host can move. */
  handle?: SortableHandleProps;
  itemRef?: (element: HTMLLIElement | null) => void;
  dragging?: boolean;
  /** The code warnings the item's creation returned (spec 026, FR-019). */
  initialWarnings?: CodeWarning[];
  /** The host just added this item: it scrolls into view and takes the focus, once. */
  added?: boolean;
  onAdded?: () => void;
}) {
  const t = useTranslations("guide");
  const ask = useConfirm();
  const online = useOnline();
  const shared = item.sharedBlockId !== null;
  // Spec 032b R4: a shared block's items are edited here too, through the shared block.
  const editable = canEdit && item.kind !== "fact";
  const text = item.texts[language] ?? item.texts[item.sourceLanguage];
  const key = draftKey(item.id, language);
  const [state, setState] = useState<"saved" | "saving" | "unsaved">("saved");
  const [warnings, setWarnings] = useState<CodeWarning[]>(initialWarnings ?? []);
  const [editingRecommendation, setEditingRecommendation] = useState(false);
  const [editingStep, setEditingStep] = useState(false);
  /** Remounts the editor when the server changed the text, such as after a move (FR-019). */
  const [editorKey, setEditorKey] = useState(0);
  // Kept from the first render: the caller clears `added` before the text editor has loaded.
  const [focusText] = useState(added);
  const pending = useRef<GuideDocument | null>(readLocalDraft<GuideDocument>(key));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const card = useRef<HTMLLIElement | null>(null);

  const labelFor = (fieldId: string) =>
    view.lockedFields.find((field) => field.id === fieldId)?.label ?? t("editor.lockedField");

  async function flush() {
    const doc = pending.current;
    if (!doc || !online) {
      if (doc) setState("unsaved");
      return;
    }
    setState("saving");
    try {
      setWarnings(await actions.save(item, { doc }));
      if (pending.current === doc) {
        pending.current = null;
        clearLocalDraft(key);
      }
      setState("saved");
    } catch {
      setState("unsaved");
    }
  }

  // Sends text kept on the device once the connection returns (FR-070).
  useEffect(() => {
    if (online && pending.current) void flush();
  }, [online]);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!added) return;
    card.current?.scrollIntoView({ block: "center" });
    // A text's own editor takes the focus, ready to write.
    if (item.kind !== "text") card.current?.focus({ preventScroll: true });
    onAdded?.();
  }, []);

  // The card can render before its creation's warnings reach it.
  useEffect(() => {
    if (initialWarnings?.length) setWarnings(initialWarnings);
  }, [initialWarnings]);

  function changed(doc: GuideDocument) {
    pending.current = doc;
    saveLocalDraft(key, doc);
    setState("unsaved");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), AUTOSAVE_DELAY_MS);
  }

  const label = shared ? null : sourceLabel(t, item);
  const fact = item.factKey
    ? {
        check_in_time:
          view.facts.checkInTime && t("facts.check_in_time", { time: view.facts.checkInTime }),
        checkout_time:
          view.facts.checkoutTime && t("facts.checkout_time", { time: view.facts.checkoutTime }),
        max_guests:
          view.facts.maxGuests !== null && t("facts.max_guests", { count: view.facts.maxGuests }),
        address: view.facts.address && t("facts.address", { address: view.facts.address }),
      }[item.factKey]
    : null;

  const handleName = plainOf(text?.doc).trim().slice(0, 40) || label || item.kind;

  return (
    <li
      className={dragging ? "content-item is-dragging" : "content-item"}
      tabIndex={-1}
      ref={(element) => {
        card.current = element;
        itemRef?.(element);
      }}
    >
      <div className="content-item-head">
        {editable && handle && (
          <button
            type="button"
            className="drag-handle"
            aria-label={t("editor.dragHandle", { name: handleName })}
            aria-describedby="drag-help"
            title={t("editor.dragHelp")}
            {...handle}
          >
            <span aria-hidden="true">⠿</span>
          </button>
        )}
        {label && (
          <span className={item.reviewed ? "badge badge-success" : "badge badge-waiting"}>
            {item.reviewed ? label : `${label} · ${t("editor.needsReview")}`}
          </span>
        )}
        {editable && state !== "saved" && (
          <span className="muted" aria-live="polite">
            {state === "saving"
              ? t("editor.saving")
              : online
                ? t("editor.unsaved")
                : t("editor.offline")}
          </span>
        )}
      </div>

      {item.kind === "fact" && (
        <p>
          {fact || "—"}{" "}
          {canEdit && (
            <a className="button-link" href={`/${locale}/properties/${propertyId}`}>
              {t("facts.editInProperty")}
            </a>
          )}
        </p>
      )}

      {item.kind === "text" &&
        (editable ? (
          <TextItemEditor
            key={editorKey}
            doc={(pending.current ?? text?.doc ?? null) as GuideDocument | null}
            labelFor={labelFor}
            onChange={changed}
            ariaLabel={t("editor.textPlaceholder")}
            autoFocus={focusText && editorKey === 0}
            lockedFields={view.lockedFields.filter((field) => "isSet" in field)}
          />
        ) : (
          <GuideDocumentView
            doc={text?.doc as RenderableDocument | null}
            renderLockedField={(id) => `🔒 ${labelFor(id)}`}
          />
        ))}

      {(item.kind === "image" || item.kind === "video") && item.media && (
        <figure>
          {item.kind === "image" && item.media.urls.small && (
            <img
              src={item.media.urls.small}
              alt={plainOf(text?.doc)}
              width={item.media.width ?? undefined}
              height={item.media.height ?? undefined}
              loading="lazy"
              className="content-item-media"
            />
          )}
          {item.kind === "video" && item.media.urls.original && (
            <video
              src={item.media.urls.original}
              controls
              preload="metadata"
              className="content-item-media"
            />
          )}
          {item.kind === "video" && item.media.videoCodec === "hevc" && (
            <p className="field-hint">{t("media.hevcNote")}</p>
          )}
          {editable ? (
            <input
              aria-label={item.kind === "video" ? t("editor.videoCaption") : t("editor.caption")}
              placeholder={item.kind === "video" ? t("editor.videoCaption") : t("editor.caption")}
              defaultValue={plainOf(text?.doc)}
              maxLength={item.kind === "video" ? 140 : 300}
              onBlur={(event) => {
                if (event.target.value.trim() !== plainOf(text?.doc))
                  void actions.save(item, { doc: paragraphs(event.target.value) });
              }}
            />
          ) : (
            <figcaption>{plainOf(text?.doc)}</figcaption>
          )}
        </figure>
      )}

      {item.kind === "step" &&
        (editingStep ? (
          <StepForm
            saveClass={formButtonClass(view)}
            initial={{
              title: paragraphTexts(text?.doc)[0] ?? "",
              line: paragraphTexts(text?.doc)[1] ?? "",
            }}
            onCancel={() => setEditingStep(false)}
            onSave={async (title, line) => {
              // The editor shows a failed save; the form then stays open with the text.
              const saved = await actions.save(item, { doc: paragraphs(title, line) }).then(
                (found) => found,
                () => null,
              );
              if (!saved) return;
              setWarnings(saved);
              setEditingStep(false);
            }}
          />
        ) : (
          <div>
            {item.media?.urls.small && (
              <img
                src={item.media.urls.small}
                alt={t("editor.stepPhoto")}
                width={item.media.width ?? undefined}
                height={item.media.height ?? undefined}
                loading="lazy"
                className="content-item-media"
              />
            )}
            <strong>{paragraphTexts(text?.doc)[0]}</strong>
            {paragraphTexts(text?.doc)[1] && <p>{paragraphTexts(text?.doc)[1]}</p>}
            {editable && (
              <div className="actions">
                <button type="button" className="button-link" onClick={() => setEditingStep(true)}>
                  {t("editor.edit")}
                </button>
                <MediaUploadButton
                  propertyId={propertyId}
                  kind="image"
                  label={item.media ? t("editor.stepPhotoChange") : t("editor.stepPhotoAdd")}
                  onReady={async (media) => {
                    await actions.save(item, { mediaId: media.id });
                  }}
                  disabled={!online}
                />
                {item.media && (
                  <button
                    type="button"
                    className="button-link"
                    onClick={() => void actions.save(item, { mediaId: null })}
                  >
                    {t("editor.stepPhotoRemove")}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}

      {item.kind === "document" && item.media && (
        <div>
          {editable ? (
            <>
              <label htmlFor={`document-title-${item.id}`}>{t("editor.documentTitle")}</label>
              <input
                id={`document-title-${item.id}`}
                defaultValue={plainOf(text?.doc)}
                maxLength={80}
                required
                onBlur={(event) => {
                  const value = event.target.value.trim();
                  if (value && value !== plainOf(text?.doc))
                    void actions.save(item, { doc: paragraphs(value) });
                }}
              />
            </>
          ) : (
            <strong>{plainOf(text?.doc)}</strong>
          )}{" "}
          <span className="muted">
            {t("editor.documentMeta", { size: fileSize(item.media.bytes ?? 0, locale) })}
          </span>{" "}
          {item.media.urls.original && (
            <a href={item.media.urls.original} target="_blank" rel="noopener noreferrer">
              {t("editor.open")}
            </a>
          )}
        </div>
      )}

      {item.kind === "recommendation" &&
        item.recommendation &&
        (editingRecommendation ? (
          <RecommendationForm
            saveClass={formButtonClass(view)}
            initial={item.recommendation}
            initialTip={plainOf(text?.doc)}
            onCancel={() => setEditingRecommendation(false)}
            onSave={async (recommendation, tip) => {
              const saved = await actions.save(item, { recommendation, doc: paragraphs(tip) }).then(
                () => true,
                () => false,
              );
              if (saved) setEditingRecommendation(false);
            }}
          />
        ) : (
          <div>
            <strong>{item.recommendation.name}</strong> ·{" "}
            {t(`recommendation.categories.${item.recommendation.category}`)}
            {item.recommendation.benefit && item.recommendation.benefit !== "none" && (
              <p className="field-hint">{t("recommendation.disclosure")}</p>
            )}
            <GuideDocumentView
              doc={text?.doc as RenderableDocument | null}
              renderLockedField={() => ""}
            />
            {editable && (
              <button
                type="button"
                className="button-link"
                onClick={() => setEditingRecommendation(true)}
              >
                {t("editor.edit")}
              </button>
            )}
          </div>
        ))}

      {warnings.length > 0 && (
        <p className="alert alert-info" role="status">
          {t("editor.codeWarning")}{" "}
          <button
            type="button"
            className="button-link"
            onClick={async () => {
              const [warning] = warnings;
              if (!warning) return;
              await flush();
              if (await actions.moveToLocked(item, warning)) {
                pending.current = null;
                clearLocalDraft(key);
                setWarnings([]);
                setEditorKey((current) => current + 1);
              }
            }}
          >
            {t("locked.move")}
          </button>{" "}
          <button
            type="button"
            className="button-link"
            onClick={async () => {
              await actions.save(item, { keepCodeWarning: true });
              setWarnings([]);
            }}
          >
            {t("editor.keepAsText")}
          </button>
        </p>
      )}

      {editable && (
        <div className="item-actions">
          {!item.reviewed && (
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={() => void actions.approve(item)}
            >
              {t("editor.approve")}
            </button>
          )}
          <button
            type="button"
            className="button button-danger-quiet button-small item-actions-delete"
            onClick={() =>
              void ask({
                title: t("editor.deleteConfirm"),
                action: t("editor.delete"),
                danger: true,
              }).then((confirmed) => {
                if (confirmed) void actions.remove(item);
              })
            }
          >
            {t("editor.delete")}
          </button>
        </div>
      )}
    </li>
  );
}
