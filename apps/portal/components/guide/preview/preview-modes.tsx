"use client";

import Link from "next/link";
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
  const languageNames = useTranslations("properties.facts.languages");
  const current = { source, view, ...(lang ? { lang } : {}) };
  const sources = ["draft", "published", ...(/^\d+$/.test(source) ? [source] : [])];
  const sourceLabel = (value: string) =>
    value === "draft"
      ? t("draft")
      : value === "published"
        ? t("published")
        : t("version", { number: Number(value) });
  return (
    <div className="preview-modes">
      <fieldset>
        <legend>{t("viewAs")}</legend>
        <div className="segmented">
          {PREVIEW_VIEW_VALUES.map((value) => (
            <Choice
              key={value}
              href={previewHref(base, current, { view: value })}
              current={value === view}
            >
              {t(`views.${value}`)}
            </Choice>
          ))}
        </div>
      </fieldset>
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

/**
 * The check-in card as the chosen guest sees it (spec 032b FR-024): the access method and the
 * times for everyone; with the stay link, each code's place, masked. The preview never has a value.
 */
export function PreviewCheckIn({ checkIn, view }: Pick<GuidePreview, "checkIn" | "view">) {
  const t = useTranslations("guide.preview");
  const methods = useTranslations("properties.house.access.method");
  return (
    <section className="preview-checkin" aria-labelledby="preview-checkin-title">
      <h3 id="preview-checkin-title">{t("checkInTitle")}</h3>
      {(checkIn.checkInTime || checkIn.checkoutTime) && (
        <p>
          {t("times", {
            checkIn: checkIn.checkInTime ?? "—",
            checkOut: checkIn.checkoutTime ?? "—",
          })}
        </p>
      )}
      {checkIn.method && <p>{t("method", { method: methods(checkIn.method) })}</p>}
      {checkIn.codes.length > 0 && (
        <ul className="preview-codes">
          {checkIn.codes.map((code) => (
            <li key={code.label}>
              {code.label}: <span aria-label={t("codeHidden")}>••••</span>
            </li>
          ))}
        </ul>
      )}
      {view === "property" && <p className="muted">{t("codesOnStay")}</p>}
      {view === "outside" && <p className="muted">{t("codesDuringStay")}</p>}
    </section>
  );
}
