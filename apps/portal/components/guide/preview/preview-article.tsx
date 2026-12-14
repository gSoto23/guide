"use client";

import { useTranslations } from "next-intl";
import type { GuidePreview, PreviewItem } from "@guidesk/contracts";
import { GuideDocumentView, type RenderableDocument } from "@guidesk/ui";
import { PreviewCheckIn } from "./preview-modes";

/**
 * The guide as the chosen guest reads it (spec 032b H7): the check-in card and each block, with
 * locked fields as placeholders and facts current at view time. Its labels come from the
 * preview's language, which the preview page provides (FR-023).
 */
export function PreviewArticle({ preview }: { preview: GuidePreview }) {
  const t = useTranslations("guide");

  const labelFor = (fieldId: string) =>
    preview.lockedFields.find((field) => field.id === fieldId)?.label ?? t("editor.lockedField");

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

  return (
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
  );
}
