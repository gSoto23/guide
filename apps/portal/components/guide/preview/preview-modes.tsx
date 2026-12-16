"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useId, useOptimistic } from "react";
import { useTranslations } from "next-intl";
import type { GuidePreview } from "@guidesk/contracts";
import { PREVIEW_VIEW_VALUES } from "@guidesk/contracts/values";

export type PreviewViewValue = (typeof PREVIEW_VIEW_VALUES)[number];

/** The preview's address for a choice; the others stay as they are (spec 032b US2 #3). */
export function previewHref(
  base: string,
  current: { source: string; view: PreviewViewValue; lang?: string },
  next: { source?: string; view?: PreviewViewValue; lang?: string },
): string {
  const lang = next.lang ?? current.lang;
  const query = new URLSearchParams({
    source: next.source ?? current.source,
    view: next.view ?? current.view,
    ...(lang ? { lang } : {}),
  });
  return `${base}/preview?${query.toString()}`;
}

function Choice({ href, current, children }: { href: string; current: boolean; children: string }) {
  return (
    <Link
      href={href}
      className="button"
      aria-current={current ? "true" : undefined}
      scroll={false}
      replace
    >
      {children}
    </Link>
  );
}

/**
 * The preview's controls (spec 032b FR-023, screen H7): «Ver como» with the three guests, the
 * guide's languages, and which content (the draft, the published guide or a version).
 */
export function PreviewModes({
  base,
  source,
  view,
  lang,
  preview,
}: {
  base: string;
  source: string;
  view: PreviewViewValue;
  lang?: "es" | "en";
  preview: GuidePreview | null;
}) {
  const t = useTranslations("guide.preview");
  const router = useRouter();
  const viewId = useId();
  const languageNames = useTranslations("properties.facts.languages");
  const current = { source, view, ...(lang ? { lang } : {}) };
  const sources = ["draft", "published", ...(/^\d+$/.test(source) ? [source] : [])];
  const sourceLabel = (value: string) =>
    value === "draft"
      ? t("draft")
      : value === "published"
        ? t("published")
        : t("version", { number: Number(value) });
  // The chosen guest shows at once, while the page for it loads.
  const [chosen, setChosen] = useOptimistic(view);
  const chooseView = (value: PreviewViewValue) =>
    startTransition(() => {
      setChosen(value);
      router.replace(previewHref(base, current, { view: value }), { scroll: false });
    });
  return (
    <div className="preview-modes">
      {/* Design system, segmented control: names this long are radios beside the phone (from
          1024 px) and a select under that, so nothing is cut or covers the preview. */}
      <fieldset className="preview-view-wide">
        <legend>{t("viewAs")}</legend>
        <div className="choices">
          {PREVIEW_VIEW_VALUES.map((value) => (
            <label key={value} className="choice">
              <input
                type="radio"
                name={`${viewId}-wide`}
                value={value}
                checked={value === chosen}
                onChange={() => chooseView(value)}
              />
              <span>{t(`views.${value}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field preview-view-narrow">
        <label htmlFor={viewId}>{t("viewAs")}</label>
        <select
          id={viewId}
          value={chosen}
          onChange={(event) => chooseView(event.target.value as PreviewViewValue)}
        >
          {PREVIEW_VIEW_VALUES.map((value) => (
            <option key={value} value={value}>
              {t(`views.${value}`)}
            </option>
          ))}
        </select>
      </div>
      {preview && preview.languages.length > 1 && (
        <fieldset>
          <legend>{t("language")}</legend>
          <div className="segmented">
            {preview.languages.map((language) => (
              <Choice
                key={language}
                href={previewHref(base, current, { lang: language })}
                current={language === preview.language}
              >
                {languageNames(language)}
              </Choice>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend>{t("content")}</legend>
        <div className="segmented">
          {sources.map((value) => (
            <Choice
              key={value}
              href={previewHref(base, current, { source: value })}
              current={value === source}
            >
              {sourceLabel(value)}
            </Choice>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
