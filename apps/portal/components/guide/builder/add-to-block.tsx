"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { MediaView } from "@guidesk/contracts";

/**
 * The upload buttons load right after the editor (research R12); a same-size placeholder keeps
 * the row still meanwhile.
 */
const MediaUploadButton = dynamic(
  () => import("../media-upload").then((m) => m.MediaUploadButton),
  {
    ssr: false,
    loading: () => <span className="button button-secondary" aria-hidden="true" />,
  },
);

/**
 * «Agregar al bloque» (spec 032b FR-005): text, a video, steps, photos or a PDF, plus a
 * recommendation in «Recomendaciones locales». Each goes through today's editors and limits. A
 * shared block holds text, videos, photos and recommendations only (spec 032b R4).
 */
export function AddToBlock({
  propertyId,
  recommendations,
  disabled,
  onText,
  onMedia,
  onStep,
  onRecommendation,
  shared = false,
}: {
  propertyId: string;
  recommendations: boolean;
  disabled: boolean;
  onText: () => void;
  onMedia: (media: MediaView, fileName: string) => Promise<void>;
  onStep: () => void;
  onRecommendation: () => void;
  shared?: boolean;
}) {
  const t = useTranslations("guide.builder");
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="add-to-block" role="group" aria-labelledby="add-to-block-title">
      <h3 id="add-to-block-title" className="add-to-block-title">
        {t("addToBlock")}
      </h3>
      {/* Spec 036a FR-024: an even grid, with an upload's error under it. */}
      <div className="add-to-block-grid">
        <button
          type="button"
          className="button button-secondary"
          onClick={onText}
          disabled={disabled}
        >
          {t("text")}
        </button>
        <MediaUploadButton
          propertyId={propertyId}
          kind="video"
          label={t("video")}
          onReady={onMedia}
          disabled={disabled}
          onError={setError}
        />
        {!shared && (
          <button
            type="button"
            className="button button-secondary"
            onClick={onStep}
            disabled={disabled}
          >
            {t("steps")}
          </button>
        )}
        <MediaUploadButton
          propertyId={propertyId}
          kind="image"
          label={t("photos")}
          onReady={onMedia}
          disabled={disabled}
          onError={setError}
        />
        {!shared && (
          <MediaUploadButton
            propertyId={propertyId}
            kind="document"
            label={t("document")}
            onReady={onMedia}
            disabled={disabled}
            onError={setError}
          />
        )}
        {recommendations && (
          <button
            type="button"
            className="button button-secondary"
            onClick={onRecommendation}
            disabled={disabled}
          >
            {t("recommendation")}
          </button>
        )}
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The block photo's own control: «Cambiar» or «Agregar foto de fondo» (spec 032b R2). */
export function CoverUpload({
  propertyId,
  label,
  disabled,
  onReady,
  onError,
}: {
  propertyId: string;
  label: string;
  disabled: boolean;
  onReady: (media: MediaView) => Promise<void>;
  onError: (message: string | null) => void;
}) {
  return (
    <MediaUploadButton
      propertyId={propertyId}
      kind="image"
      label={label}
      onReady={(media) => onReady(media)}
      disabled={disabled}
      onError={onError}
    />
  );
}
