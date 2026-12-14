"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import type { GuidePreview } from "@guidesk/contracts";
import { Modal } from "@/components/modal";
import type { PreviewTarget } from "@/lib/guide/preview-target";
import { problemOf } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { GuestPreviewFrame, type GuestPage } from "./preview/guest-frame";
import { PreviewModes, previewHref, type PreviewViewValue } from "./preview/preview-modes";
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
 * «Vista previa» (feature 003 US3, FR-054; spec 032b US2, screen H7; spec 032c US3): the guest
 * page itself as a chosen guest sees it («Ver como»), in each guide language, from the draft,
 * the published guide or a version, with codes masked and facts current at view time. Beside it,
 * the test chat answers from the published guide; on a phone it opens in a sheet.
 */
export function GuidePreviewView({
  locale,
  propertyId,
  source,
  view,
  lang,
  catalogs,
  mapsKey,
  stylesheet,
}: {
  locale: string;
  propertyId: string;
  source: string;
  view: PreviewViewValue;
  lang?: "es" | "en";
  /** The guest catalogs of both guide languages (the guest's labels, not the host's). */
  catalogs: Record<"es" | "en", object>;
  mapsKey: string | null;
  stylesheet: string;
}) {
  const t = useTranslations("guide");
  const errors = useTranslations("errors");
  const router = useRouter();
  const workspace = useWorkspace();
  const wide = useWide();
  const [preview, setPreview] = useState<GuidePreview | null>(null);
  const [missing, setMissing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [page, setPage] = useState<GuestPage>({ kind: "home" });
  const base = `/${locale}/properties/${propertyId}/guide`;

  // A tile, «Volver» or the bar's language menu inside the guest page (spec 032c FR-020).
  const onNavigate = useCallback(
    (target: Exclude<PreviewTarget, { kind: "external" | "inert" }>) => {
      setPage(
        target.kind === "section"
          ? { kind: "section", sectionId: target.sectionId }
          : { kind: "home" },
      );
      if (target.language !== (preview?.language ?? lang)) {
        router.replace(
          previewHref(base, { source, view, ...(lang ? { lang } : {}) }, { lang: target.language }),
          {
            scroll: false,
          },
        );
      }
    },
    [base, lang, preview?.language, router, source, view],
  );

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
        {preview ? t("preview.titleFor", { name: preview.guide.propertyName }) : t("preview.title")}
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
            <GuestPreviewFrame
              preview={preview}
              page={page}
              catalog={catalogs[preview.language]}
              mapsKey={mapsKey}
              stylesheet={stylesheet}
              onNavigate={onNavigate}
            />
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
