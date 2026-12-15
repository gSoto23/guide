"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useTranslations } from "next-intl";
import type { MediaUpload, MediaView } from "@guidesk/contracts";
import { problemOf } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";

const POLL_MS = 2000;
/** The malware scan and processing can take a couple of minutes (research R9). */
const GIVE_UP_MS = 4 * 60 * 1000;

/**
 * Adds a photo, a short video or, for spec 026, a block's PDF (FR-009, research R9): images are
 * re-encoded in the browser first (which also drops their location data early), files go straight
 * to the uploads bucket through a presigned form, and the media is ready once the worker has
 * checked and cleaned it. `onReady` also gets the file's name, a PDF's first title.
 *
 * The file input and the button are siblings with no wrapper, so the button is a member of its
 * parent's row; a parent with `onError` shows the message under that row (spec 036a FR-023).
 */
export function MediaUploadButton({
  propertyId,
  kind,
  label,
  onReady,
  disabled,
  onError,
}: {
  propertyId: string;
  kind: "image" | "video" | "document";
  label: string;
  onReady: (media: MediaView, fileName: string) => Promise<void>;
  disabled?: boolean;
  /** Where the parent shows a failed upload's message; without it, it shows after the button. */
  onError?: (message: string | null) => void;
}) {
  const t = useTranslations("guide.media");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "uploading" | "processing">("idle");
  const [ownMessage, setOwnMessage] = useState<string | null>(null);
  const setMessage = onError ?? setOwnMessage;

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !workspace) return;
    setMessage(null);
    let blob: Blob = file;
    let contentType = file.type;
    if (kind === "image") {
      const { normalizeImage } = await import("@/lib/image-normalize");
      const normalized = await normalizeImage(file);
      if (!normalized.ok) {
        setMessage(
          normalized.reason === "cannot_decode"
            ? t("heicUnsupported")
            : t("rejected", { reason: t("reasons.too_large") }),
        );
        return;
      }
      blob = normalized.blob;
      contentType = "image/jpeg";
    }
    setStatus("uploading");
    try {
      const created = await workspace.api.post<MediaUpload>(
        `/properties/${propertyId}/guide/media`,
        { kind, contentType, size: blob.size, fileName: file.name.slice(0, 200) || "file" },
        { idempotent: true },
      );
      const body = new FormData();
      for (const [name, value] of Object.entries(created.upload.fields)) body.append(name, value);
      body.append("file", blob, file.name || "file");
      let uploaded: Response;
      try {
        uploaded = await fetch(created.upload.url, { method: "POST", body });
      } catch {
        // Feature 020 FR-007: the file never reached storage (connection or browser block).
        setMessage(t("uploadNetwork"));
        return;
      }
      if (!uploaded.ok) {
        setMessage(t("uploadFailed", { status: uploaded.status }));
        return;
      }
      setStatus("processing");
      let media = await workspace.api.post<MediaView>(
        `/properties/${propertyId}/guide/media/${created.mediaId}/complete`,
      );
      const started = Date.now();
      while (media.status === "processing" && Date.now() - started < GIVE_UP_MS) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        media = await workspace.api.get<MediaView>(
          `/properties/${propertyId}/guide/media/${created.mediaId}`,
        );
      }
      if (media.status === "processing") {
        // The safety check has not answered yet: the file was not added (feature 020 FR-007).
        setMessage(t("stillChecking"));
        return;
      }
      if (media.status !== "ready") {
        setMessage(t("rejected", { reason: t(`reasons.${media.rejectReason ?? "unreadable"}`) }));
        return;
      }
      await onReady(media, file.name);
    } catch (caught) {
      const code = problemOf(caught)?.code;
      setMessage(
        code === "storage_limit_reached" || code === "item_limit" || code === "network"
          ? errors(code)
          : code === "validation_failed"
            ? t("rejected", {
                reason: `${t("reasons.unsupported_type")} / ${t("reasons.too_large")}`,
              })
            : code && errors.has(code)
              ? errors(code)
              : t("uploadUnknown"),
      );
    } finally {
      setStatus("idle");
    }
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        className="visually-hidden"
        accept={
          kind === "image"
            ? "image/*"
            : kind === "document"
              ? "application/pdf"
              : "video/mp4,video/quicktime"
        }
        capture={kind === "image" ? "environment" : undefined}
        onChange={pick}
        tabIndex={-1}
        aria-hidden="true"
      />
      <button
        type="button"
        className="button button-secondary"
        disabled={disabled || status !== "idle"}
        onClick={() => input.current?.click()}
      >
        {status === "uploading"
          ? t("uploading")
          : status === "processing"
            ? t("processing")
            : label}
      </button>
      {ownMessage && (
        <span className="field-error" role="alert">
          {ownMessage}
        </span>
      )}
    </>
  );
}
