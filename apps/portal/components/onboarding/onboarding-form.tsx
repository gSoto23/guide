"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { OnboardingResponse } from "@guidesk/contracts";
import { PROPERTIES_BUCKET_VALUES } from "@guidesk/contracts/values";
import { ApiError, apiFetch } from "@/lib/api";
import { useMeContext } from "@/lib/me-context";
import { noWorkspacePath, startTarget } from "@/lib/no-workspace";
import { NO_ANSWERS, onboardingBody, PMS_CHOICES, type OnboardingAnswers } from "@/lib/onboarding";
import { LoadingSkeleton } from "../loading-skeleton";

/** Countries shown first: the launch markets (LATAM + US). Any other country can be skipped. */
const COUNTRIES = ["CR", "MX", "CO", "PA", "GT", "DO", "PE", "AR", "CL", "BR", "US"] as const;

/** One, two or three outlined houses for the property-count cards; decorative. */
function Houses({ count }: { count: number }) {
  return (
    <svg
      className="option-tile-art"
      width={16 * count}
      height={20}
      viewBox={`0 0 ${16 * count} 20`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {Array.from({ length: count }, (_, index) => (
        <path key={index} d={`M${2 + 16 * index} 15.5V9.6L${8 + 16 * index} 4.8l6 4.8v5.9z`} />
      ))}
    </svg>
  );
}

/**
 * At most three optional questions (spec 001 FR-005; spec 041 FR-002 to FR-006): cards that are
 * real radios, so arrow keys move between them and assistive technology reads the choice; «Sí»
 * opens the list of programs. With no workspace the page sends the person where /start would,
 * since the next step needs one (FR-011).
 */
export function OnboardingForm({ locale }: { locale: string }) {
  const t = useTranslations("onboarding");
  const errors = useTranslations("errors");
  const common = useTranslations("common");
  const failedText = useTranslations("noWorkspace")("accountFailed");
  const router = useRouter();
  const context = useMeContext();
  const me = context?.me ?? null;
  const [answers, setAnswers] = useState<OnboardingAnswers>(NO_ANSWERS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const target = me ? startTarget(me) : null;

  useEffect(() => {
    if (target && target !== "host") router.replace(noWorkspacePath(locale, target));
  }, [locale, router, target]);

  function set(change: Partial<OnboardingAnswers>) {
    setAnswers((current) => ({ ...current, ...change }));
  }

  async function save(skipped: boolean) {
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<OnboardingResponse>("/api/v1/me/onboarding", {
        method: "PUT",
        body: skipped ? { skipped: true } : onboardingBody(answers),
      });
      router.push(`/${locale}/properties/new?path=${result.path}`);
    } catch (failure) {
      const code = failure instanceof ApiError ? failure.problem.code : "internal_error";
      setError(errors(code as "internal_error"));
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save(false);
  }

  if (context?.failed && !me) {
    return (
      <div className="alert alert-error" role="alert">
        <p>{failedText}</p>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => void context.refresh()}
        >
          {common("retry")}
        </button>
      </div>
    );
  }
  if (target !== "host") return <LoadingSkeleton label={t("loading")} />;

  return (
    <form onSubmit={submit} className="onboarding-form">
      <fieldset>
        <legend>{t("propertiesQuestion")}</legend>
        <div className="option-tiles option-tiles-3">
          {PROPERTIES_BUCKET_VALUES.map((value, index) => (
            <label key={value} className="option-tile">
              <input
                type="radio"
                name="bucket"
                value={value}
                checked={answers.bucket === value}
                onChange={() => set({ bucket: value })}
              />
              <Houses count={index + 1} />
              {t(`buckets.${value}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset aria-describedby="pms-hint">
        <legend>{t("pmsQuestion")}</legend>
        <p id="pms-hint" className="field-hint onboarding-hint">
          {t("pmsHint")}
        </p>
        <div className="option-tiles">
          {(["no", "yes"] as const).map((value) => (
            <label key={value} className="option-tile">
              <input
                type="radio"
                name="uses-pms"
                value={value}
                checked={answers.usesPms === value}
                // «No» clears the program, so a later «Sí» starts empty (FR-003).
                onChange={() =>
                  set(
                    value === "no" ? { usesPms: value, pms: "", pmsOther: "" } : { usesPms: value },
                  )
                }
              />
              {t(value === "no" ? "pmsNo" : "pmsYes")}
            </label>
          ))}
        </div>
        {answers.usesPms === "yes" ? (
          <>
            <label htmlFor="pms" className="visually-hidden">
              {t("pmsWhich")}
            </label>
            <select
              id="pms"
              className="onboarding-pms"
              value={answers.pms}
              onChange={(event) => set({ pms: event.target.value })}
            >
              <option value="">{t("pmsChoose")}</option>
              {PMS_CHOICES.map((value) => (
                <option key={value} value={value}>
                  {t(`pms.${value}`)}
                </option>
              ))}
            </select>
            {answers.pms === "other" ? (
              <>
                <label htmlFor="pmsOther">{t("pmsOtherLabel")}</label>
                <input
                  id="pmsOther"
                  maxLength={80}
                  value={answers.pmsOther}
                  onChange={(event) => set({ pmsOther: event.target.value })}
                />
              </>
            ) : null}
          </>
        ) : null}
      </fieldset>

      <label htmlFor="country">{t("countryQuestion")}</label>
      <select
        id="country"
        value={answers.country}
        onChange={(event) => set({ country: event.target.value })}
      >
        <option value="">{t("countryChoose")}</option>
        {COUNTRIES.map((code) => (
          <option key={code} value={code}>
            {t(`countries.${code}`)}
          </option>
        ))}
      </select>

      <button type="submit" className="button button-primary onboarding-continue" disabled={busy}>
        {t("continue")}
      </button>
      <button
        type="button"
        className="button button-link onboarding-skip"
        onClick={() => void save(true)}
        disabled={busy}
      >
        {t("skip")}
      </button>
      {error ? (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
