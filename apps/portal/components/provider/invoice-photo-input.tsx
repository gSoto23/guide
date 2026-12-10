"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { prepareInvoicePhoto } from "@/lib/provider/photo";
import { formatTime } from "@/lib/provider/format";

export interface InvoicePhoto {
  blob: Blob;
  takenAt: string;
}

/**
 * «Foto de la factura» (spec 029 P3, FR-023): the phone's own camera through a file input (no
 * in-page scanner), downscaled before anything is sent, with a thumbnail and «Tomar otra».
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
    <fieldset className="invoice-photo" aria-describedby={message ? `${id}-error` : undefined}>
      <legend>{t("photo")}</legend>
      {photo && preview ? (
        <div className="invoice-photo-taken">
          {/* A blob URL of the downscaled photo, shown as it will be sent. */}
          <img src={preview} alt={t("photoAlt")} width={72} height={96} />
          <span>{t("photoTaken", { time: formatTime(locale, photo.takenAt, timeZone) })}</span>
        </div>
      ) : null}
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
        className="button button-secondary"
        onClick={() => input.current?.click()}
      >
        {photo ? t("retake") : t("takePhoto")}
      </button>
      {message ? (
        <p id={`${id}-error`} className="field-error" role="alert">
          {message}
        </p>
      ) : null}
    </fieldset>
  );
}
