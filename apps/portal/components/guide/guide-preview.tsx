"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { NextIntlClientProvider, useTimeZone, useTranslations } from "next-intl";
import type { GuidePreview } from "@guidesk/contracts";
import { Modal } from "@/components/modal";
import type { PreviewArticleMessages } from "@/lib/guide/preview-messages";
import { problemOf } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { PreviewArticle } from "./preview/preview-article";
import { PreviewModes, type PreviewViewValue } from "./preview/preview-modes";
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
  articleMessages,
}: {
  locale: string;
  propertyId: string;
  source: string;
  view: PreviewViewValue;
  lang?: "es" | "en";
  articleMessages: PreviewArticleMessages;
}) {
  const t = useTranslations("guide");
  const errors = useTranslations("errors");
  const timeZone = useTimeZone();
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
            // The guest's labels follow the preview's language, not the host's (FR-023).
            <NextIntlClientProvider
              locale={preview.language}
              messages={articleMessages[preview.language]}
              timeZone={timeZone}
            >
              <PreviewArticle preview={preview} />
            </NextIntlClientProvider>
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
