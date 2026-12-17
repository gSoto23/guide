"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ShareOverview } from "@guidesk/contracts";
import { Segmented } from "@/components/segmented";
import { CopyButton } from "./copy-button";

const PLATFORMS = [
  { key: "airbnb", name: "Airbnb" },
  { key: "booking", name: "Booking.com" },
  { key: "vrbo", name: "Vrbo" },
] as const;

const STEPS = ["open", "paste", "send"] as const;

/**
 * «Mensaje para cada reserva» (feature 004 FR-038; spec 038 FR-026): the full text in the guest's
 * language, as a chat shows it, and the steps to program it in each platform.
 */
export function MessageTemplate({
  locale,
  templates,
  link,
}: {
  locale: string;
  templates: NonNullable<ShareOverview["templates"]>;
  link: string;
}) {
  const t = useTranslations("share");
  const [language, setLanguage] = useState<"es" | "en">(locale === "en" ? "en" : "es");
  const [platform, setPlatform] = useState<(typeof PLATFORMS)[number]["key"]>("airbnb");
  const text = templates[language];
  const [before, ...after] = text.split(link);

  return (
    <div className="card share-template">
      <div className="share-template-head">
        <div>
          <h2>{t("template.title")}</h2>
          <p className="muted">{t("template.body")}</p>
        </div>
        <Segmented
          label={t("message.language")}
          options={[
            { key: "es", name: t("template.spanish") },
            { key: "en", name: t("template.english") },
          ]}
          value={language}
          onChange={setLanguage}
        />
      </div>
      <div className="share-template-columns">
        <div>
          <p className="share-message share-bubble" lang={language}>
            {before}
            {after.length > 0 && <span className="share-bubble-link">{link}</span>}
            {after.join(link)}
          </p>
          <CopyButton
            className="button button-tint"
            text={text}
            label={t("template.copy")}
            copiedLabel={t("template.copied")}
          />
        </div>
        <div>
          <h3>{t("template.stepsTitle")}</h3>
          <Segmented
            label={t("template.platform")}
            options={PLATFORMS}
            value={platform}
            onChange={setPlatform}
          />
          <ol className="share-steps">
            {STEPS.map((step) => (
              <li key={step}>{t(`template.steps.${platform}.${step}`)}</li>
            ))}
          </ol>
          <p className="muted share-reminder">{t("reminder")}</p>
        </div>
      </div>
    </div>
  );
}
