"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { ShareOverview } from "@guidesk/contracts";
import { AIRBNB_CODE_FIELD } from "@guidesk/domain";
import { Segmented } from "@/components/segmented";
import { CopyButton } from "./copy-button";

const PLATFORMS = [
  { key: "airbnb", name: "Airbnb" },
  { key: "booking", name: "Booking.com" },
  { key: "vrbo", name: "Vrbo" },
] as const;

const STEPS = ["open", "paste", "field", "send"] as const;

/** A hyphenated word («Wi-Fi») stays on one line in the bubble; the copied text is unchanged. */
function whole(text: string): ReactNode[] {
  // The match starts only at a word's first letter, so a long word is read once (regex lint).
  return text.split(/(?<!\p{L})(\p{L}+-\p{L}+)/u).map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} className="nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/**
 * «Mensaje automático» (feature 004 FR-038; spec 038 FR-026; spec 040 FR-H11): on Airbnb, one
 * message for every booking, its link ending in Airbnb's code detail, with the steps to program it;
 * Booking.com and Vrbo calendars carry no code, so their guests get their personal link.
 */
export function MessageTemplate({
  locale,
  templates,
  link,
  bookings,
}: {
  locale: string;
  templates: NonNullable<ShareOverview["templates"]>;
  link: string;
  /** Whether «Reservas» is below, with each stay's link: an invitado has none. */
  bookings: boolean;
}) {
  const t = useTranslations("share.template");
  const [language, setLanguage] = useState<"es" | "en">(locale === "en" ? "en" : "es");
  const [platform, setPlatform] = useState<(typeof PLATFORMS)[number]["key"]>("airbnb");
  const text = templates[language];
  const field = AIRBNB_CODE_FIELD[language];
  const linked = `${link}?r=`;
  const at = text.indexOf(`${linked}${field}`);

  return (
    <div className="card share-template">
      <h2>{t("title")}</h2>
      <p className="muted">{t("body")}</p>
      <Segmented
        label={t("platform")}
        options={PLATFORMS}
        value={platform}
        onChange={setPlatform}
      />
      {platform === "airbnb" ? (
        <div className="share-template-columns">
          <div>
            <Segmented
              label={t("language")}
              options={[
                { key: "es", name: t("spanish") },
                { key: "en", name: t("english") },
              ]}
              value={language}
              onChange={setLanguage}
            />
            <p className="share-message share-bubble" lang={language}>
              {at < 0 ? (
                whole(text)
              ) : (
                <>
                  {whole(text.slice(0, at))}
                  <span className="share-bubble-link">{linked}</span>
                  <span className="share-field">{field}</span>
                  {whole(text.slice(at + linked.length + field.length))}
                </>
              )}
            </p>
            <CopyButton
              className="button button-tint"
              text={text}
              label={t("copy")}
              copiedLabel={t("copied")}
            />
          </div>
          <div>
            <h3>{t("stepsTitle")}</h3>
            <ol className="share-steps">
              {STEPS.map((step) => (
                <li key={step}>{t(`steps.${step}`, { field })}</li>
              ))}
            </ol>
            <p className="alert alert-warning share-try">
              <strong>{t("tryTitle")}</strong> {t("try")}
            </p>
          </div>
        </div>
      ) : (
        <div className="share-personal">
          <h3>{t("personal.title")}</h3>
          <p className="muted">{t(`personal.${platform}`)}</p>
          <p className="alert alert-warning">
            {t(`personal.${platform}Note`, { domain: new URL(link).host })}
          </p>
          {bookings ? <p className="muted">{t("personal.where")}</p> : null}
        </div>
      )}
    </div>
  );
}
