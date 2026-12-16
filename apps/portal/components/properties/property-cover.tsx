"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { PropertyCover } from "@guidesk/contracts";
import { Icon, pencil } from "@guidesk/ui";
import { problemOf } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { Modal } from "../modal";

/** Loads right after the page (Performance Budget, 150 KB per route); same-size placeholder. */
const MediaUploadButton = dynamic(
  () => import("@/components/guide/media-upload").then((m) => m.MediaUploadButton),
  { ssr: false, loading: () => <span className="button button-secondary" aria-hidden="true" /> },
);

/**
 * The property's cover photo (feature 016 US1), small beside the name (founder 2026-12-16);
 * managers add, replace, describe, or remove it. The photo goes through the guide media upload
 * (spec 003). The whole photo is one «Editar foto» button, and a sheet holds the rest (spec 036a
 * FR-028); without a photo, the same space adds one. What happened is said below the header.
 */
export function PropertyCoverCard({
  propertyId,
  cover: initial,
  canManage,
  onMessage,
}: {
  propertyId: string;
  cover: PropertyCover | null;
  canManage: boolean;
  onMessage: (message: { kind: "info" | "error"; text: string } | null) => void;
}) {
  const t = useTranslations("properties.cover");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const [cover, setCover] = useState<PropertyCover | null>(initial);
  const [alt, setAlt] = useState(initial?.alt ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const hadCover = useRef(Boolean(initial));

  // Adding or removing the photo swaps the frame's button: focus stays on the frame.
  useEffect(() => {
    if (hadCover.current === Boolean(cover)) return;
    hadCover.current = Boolean(cover);
    (frame.current?.querySelector("button") ?? frame.current)?.focus();
  }, [cover]);

  if (!cover && !canManage) return null;

  function close() {
    setEditing(false);
    setMessage(null);
  }

  async function save(mediaId: string | null, description?: string) {
    if (!workspace) return;
    const tell = (kind: "info" | "error", text: string) =>
      editing && (mediaId || kind === "error") ? setMessage(text) : onMessage({ kind, text });
    setBusy(true);
    setMessage(null);
    onMessage(null);
    try {
      const result = await workspace.api.put<{ cover: PropertyCover | null }>(
        `/properties/${propertyId}/cover`,
        { mediaId, ...(description ? { alt: description } : {}) },
      );
      setCover(result.cover);
      setAlt(result.cover?.alt ?? "");
      if (!result.cover) setEditing(false);
      tell("info", mediaId ? t("saved") : t("removed"));
    } catch (caught) {
      const code = problemOf(caught)?.code;
      tell("error", code === "media_not_ready" ? t("processing") : errors("internal_error"));
    } finally {
      setBusy(false);
    }
  }

  function describe(event: FormEvent) {
    event.preventDefault();
    if (cover && alt.trim()) void save(cover.mediaId, alt.trim());
  }

  return (
    <div className="cover-frame" ref={frame} tabIndex={-1}>
      {cover ? (
        <>
          <img
            className="cover-photo"
            src={cover.url}
            srcSet={cover.smallUrl ? `${cover.smallUrl} 640w, ${cover.url} 1600w` : undefined}
            sizes="11rem"
            alt={cover.alt}
            width={1600}
            height={900}
          />
          {canManage ? (
            <button
              type="button"
              className="cover-edit"
              aria-label={t("edit")}
              onClick={() => setEditing(true)}
            >
              <span aria-hidden="true">
                <Icon data={pencil} />
                <span>{t("editShort")}</span>
              </span>
            </button>
          ) : null}
        </>
      ) : (
        <div className="cover-actions">
          <MediaUploadButton
            propertyId={propertyId}
            kind="image"
            label={t("add")}
            disabled={busy}
            onReady={async (media) => save(media.id)}
            onError={(text) => onMessage(text ? { kind: "error", text } : null)}
          />
        </div>
      )}
      {editing && cover ? (
        <Modal titleId="cover-sheet-title" className="sheet" onClose={close} busy={busy}>
          <h2 id="cover-sheet-title" tabIndex={-1}>
            {t("title")}
          </h2>
          <form className="cover-alt" onSubmit={describe}>
            <label htmlFor="cover-alt">{t("altLabel")}</label>
            <p className="field-hint">{t("altHint")}</p>
            <input
              id="cover-alt"
              maxLength={160}
              value={alt}
              onChange={(event) => setAlt(event.target.value)}
            />
            <button type="submit" className="button button-secondary" disabled={busy}>
              {t("saveAlt")}
            </button>
          </form>
          <div className="actions">
            <MediaUploadButton
              propertyId={propertyId}
              kind="image"
              label={t("change")}
              disabled={busy}
              onReady={async (media) => save(media.id)}
            />
            <button
              type="button"
              className="button button-danger-quiet"
              disabled={busy}
              onClick={() => void save(null)}
            >
              {t("remove")}
            </button>
          </div>
          {message ? (
            <p className="muted" role="status">
              {message}
            </p>
          ) : null}
          <button type="button" className="button button-primary" onClick={close}>
            {t("done")}
          </button>
        </Modal>
      ) : null}
    </div>
  );
}
