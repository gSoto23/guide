"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import type { GuidePreview, PreviewItem } from "@guidesk/contracts";
import { GuideDocumentView, type RenderableDocument } from "@guidesk/ui";
import { Modal } from "@/components/modal";
import { problemOf } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { PreviewCheckIn, PreviewModes, type PreviewViewValue } from "./preview/preview-modes";
import { TestChat } from "./preview/test-chat";

const WIDE = "(min-width: 1024px)";
const CHAT_TITLE = "test-chat-title";

function subscribeWide(onChange: () => void): () => void {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True on a desktop width; the server render assumes a phone (controls first). */
function useWide(): boolean {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

/**
 * «Vista previa» (feature 003 US3, FR-054; spec 032b US2, screen H7): the guide as a chosen guest
 * sees it («Ver como»), in each guide language, from the draft, the published guide or a version,
 * with locked fields as placeholders and facts current at view time. Beside it, the test chat
 * answers from the published guide; on a phone it opens in a sheet.
 */
export function GuidePreviewView({
  locale,
  propertyId,
  source,
  view,
  lang,
}: {
  locale: string;
  propertyId: string;
  source: string;
  view: PreviewViewValue;
  lang?: "es" | "en";
}) {
  const t = useTranslations("guide");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const wide = useWide();
  const [preview, setPreview] = useState<GuidePreview | null>(null);
  const [missing, setMissing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const base = `/${locale}/properties/${propertyId}/guide`;

  useEffect(() => {
    if (!workspace) return;
    const query = new URLSearchParams({ source, view, ...(lang ? { lang } : {}) });
    setPreview(null);
    setMissing(false);
    setFailed(false);
    workspace.api
      .get<GuidePreview>(`/properties/${propertyId}/guide/preview?${query.toString()}`)
      .then(setPreview, (caught: unknown) => {
        if (problemOf(caught)?.code === "not_found") setMissing(true);
        else setFailed(true);
      });
  }, [workspace, propertyId, source, view, lang]);

  // The house page links to `#test-chat`: on a phone it opens the sheet.
  useEffect(() => {
    if (window.location.hash === "#test-chat" && !window.matchMedia(WIDE).matches) {
      setChatOpen(true);
    }
  }, []);

  if (!workspace) return null;

  const labelFor = (fieldId: string) =>
    preview?.lockedFields.find((field) => field.id === fieldId)?.label ?? t("editor.lockedField");

  function factText(fact: NonNullable<PreviewItem["fact"]>): string {
    if (fact.value === null) return "—";
    switch (fact.key) {
      case "check_in_time":
        return t("facts.check_in_time", { time: fact.value });
      case "checkout_time":
        return t("facts.checkout_time", { time: fact.value });
      case "max_guests":
        return t("facts.max_guests", { count: Number(fact.value) });
      case "address":
        return t("facts.address", { address: fact.value });
    }
  }

  function item(entry: PreviewItem) {
    const doc = entry.doc as RenderableDocument | null;
    const caption = doc ? (
      <GuideDocumentView doc={doc} renderLockedField={(id) => `🔒 ${labelFor(id)}`} />
    ) : null;
    switch (entry.kind) {
      case "fact":
        return entry.fact ? <p>{factText(entry.fact)}</p> : null;
      case "text":
        return caption;
      case "image":
        return (
          <figure>
            {entry.media?.urls.small && (
              <img
                src={entry.media.urls.small}
                alt=""
                width={entry.media.width ?? undefined}
                height={entry.media.height ?? undefined}
                loading="lazy"
                style={{ maxWidth: "100%", height: "auto" }}
              />
            )}
            {caption && <figcaption>{caption}</figcaption>}
          </figure>
        );
      case "video":
        return (
          <figure>
            {entry.media?.urls.original && (
              <video
                src={entry.media.urls.original}
                controls
                preload="metadata"
                style={{ maxWidth: "100%" }}
              />
            )}
            {caption && <figcaption>{caption}</figcaption>}
          </figure>
        );
      case "recommendation":
        return entry.recommendation ? (
          <div>
            <strong>{entry.recommendation.name}</strong> ·{" "}
            {t(`recommendation.categories.${entry.recommendation.category}`)}
            {entry.recommendation.personalTip && (
              <span className="badge">{t("preview.personalTip")}</span>
            )}
            {entry.recommendation.url && (
              <p>
                <a
                  href={entry.recommendation.url}
                  rel="noopener noreferrer nofollow"
                  target="_blank"
                >
                  {entry.recommendation.url}
                </a>
              </p>
            )}
            {caption}
          </div>
        ) : null;
    }
  }

  const published = Boolean(preview?.guidePublished);
  const language = preview?.language ?? lang ?? (locale === "en" ? "en" : "es");
  const chat = (
    <TestChat
      key={`${propertyId}-${language}`}
      titleId={CHAT_TITLE}
      propertyId={propertyId}
      language={language}
      published={published}
    />
  );

  return (
    <section className="preview-page" aria-labelledby="preview-title">
      <p>
        <Link className="back-link" href={base}>
          {t("editor.backToGuide")}
        </Link>
      </p>
      <h1 id="preview-title">
        {preview ? t("preview.titleFor", { name: preview.propertyName }) : t("preview.title")}
      </h1>
      {source === "draft" && <p className="muted">{t("preview.showsDraft")}</p>}
      <div className="preview-layout">
        <div className="preview-controls">
          <PreviewModes base={base} source={source} view={view} lang={lang} preview={preview} />
          {wide ? (
            <div id="test-chat">{chat}</div>
          ) : (
            (preview || missing) && (
              <p className="actions">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setChatOpen(true)}
                >
                  {t("testChat.open")}
                </button>
              </p>
            )
          )}
        </div>
        <div className="preview-phone">
          {failed && <p className="alert alert-error">{errors("internal_error")}</p>}
          {missing && <p className="alert alert-info">{t("preview.notPublished")}</p>}
          {preview && (
            <article className="guide-preview" lang={preview.language}>
              <h2>{preview.propertyName}</h2>
              <PreviewCheckIn checkIn={preview.checkIn} view={preview.view} />
              {preview.sections.map((section) => (
                <section key={section.id} className="card" aria-label={section.title ?? undefined}>
                  {section.cover?.urls.small && (
                    <img
                      className="preview-cover"
                      src={section.cover.urls.small}
                      alt=""
                      width={section.cover.width ?? undefined}
                      height={section.cover.height ?? undefined}
                      loading="lazy"
                    />
                  )}
                  <h3>{section.title ?? t(`sections.${section.kind}`)}</h3>
                  {section.items.length === 0 ? (
                    <p className="muted">{t("preview.empty")}</p>
                  ) : (
                    section.items.map((entry) => (
                      <div key={entry.id} className="content-item">
                        {item(entry)}
                      </div>
                    ))
                  )}
                </section>
              ))}
            </article>
          )}
        </div>
      </div>
      {!wide && chatOpen && (
        <Modal titleId={CHAT_TITLE} className="sheet" onClose={() => setChatOpen(false)}>
          <div className="sheet-head">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setChatOpen(false)}
            >
              {t("testChat.close")}
            </button>
          </div>
          {chat}
        </Modal>
      )}
    </section>
  );
}
