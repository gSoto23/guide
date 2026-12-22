"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { camera, Icon } from "@guidesk/ui";
import { prepareInvoicePhoto } from "@/lib/provider/photo";
import { formatTime } from "@/lib/provider/format";

export interface InvoicePhoto {
  blob: Blob;
  takenAt: string;
}

/**
 * «Foto del recibo · Opcional» (spec 029 P3, FR-023; spec 039 FR-030 and mockups): a row with the
 * phone's own camera through a file input (no in-page scanner, no gallery), downscaled before
 * anything is sent; once taken, its thumbnail, its time and «Tomar otra».
 */
export function InvoicePhotoInput({
  photo,
  onPhoto,
  error,
  locale,
  timeZone,
}: {
  photo: InvoicePhoto | null;
  onPhoto: (photo: InvoicePhoto | null) => void;
  error: string | null;
  locale: string;
  timeZone: string;
}) {
  const t = useTranslations("provider.purchase");
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!photo) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(photo.blob);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function choose(file: File | undefined) {
    if (!file) return;
    setFailed(false);
    const prepared = await prepareInvoicePhoto(file);
    if (!prepared.ok) {
      setFailed(true);
      onPhoto(null);
      return;
    }
    onPhoto({ blob: prepared.blob, takenAt: new Date().toISOString() });
  }

  const message = failed ? t("photoError") : error;
  return (
    <div className="provider-step">
      <div className="provider-step-row">
        <span className="provider-step-icon" aria-hidden={photo && preview ? undefined : true}>
          {photo && preview ? (
            // A blob URL of the downscaled photo, shown as it will be sent.
            <img src={preview} alt={t("photoAlt")} width={38} height={38} />
          ) : (
            <Icon data={camera} size={20} />
          )}
        </span>
        <span className="provider-step-text">
          <span id={`${id}-title`} className="provider-step-title">
            {t("photo")}
          </span>
          <span className="provider-step-detail">
            {photo
              ? t("photoTaken", { time: formatTime(locale, photo.takenAt, timeZone) })
              : t("photoOptional")}
          </span>
        </span>
        <input
          ref={input}
          id={`${id}-file`}
          type="file"
          accept="image/jpeg,image/webp,image/*"
          capture="environment"
          hidden
          onChange={(event) => {
            void choose(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          className="button button-secondary button-small"
          aria-describedby={`${id}-title${message ? ` ${id}-error` : ""}`}
          onClick={() => input.current?.click()}
        >
          {photo ? t("retake") : t("takePhoto")}
        </button>
      </div>
      {message ? (
        <p id={`${id}-error`} className="field-error" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
