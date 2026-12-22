import type { OnboardingBody } from "@guidesk/contracts";
import { PMS_VALUES } from "@guidesk/contracts/values";

/** The programs «Sí» lists: every PMS but «No uso ninguno», which is the «No» answer (spec 041 FR-003). */
export const PMS_CHOICES = PMS_VALUES.filter(
  (value): value is Exclude<(typeof PMS_VALUES)[number], "none"> => value !== "none",
);

export interface OnboardingAnswers {
  bucket: string;
  /** «No», «Sí», or not answered. */
  usesPms: "" | "no" | "yes";
  pms: string;
  pmsOther: string;
  country: string;
}

export const NO_ANSWERS: OnboardingAnswers = {
  bucket: "",
  usesPms: "",
  pms: "",
  pmsOther: "",
  country: "",
};

/**
 * The body «Continuar» sends (spec 041 FR-003). Every question stays optional and nothing here is
 * ever an error: «No» is `none`; «Sí» with no program chosen, or «Otro» with no name, is `null`.
 */
export function onboardingBody(answers: OnboardingAnswers): OnboardingBody {
  let pms: OnboardingBody["pms"] = null;
  let pmsOther: string | null = null;
  if (answers.usesPms === "no") pms = "none";
  if (answers.usesPms === "yes" && answers.pms) {
    const other = answers.pmsOther.trim();
    if (answers.pms !== "other") pms = answers.pms as OnboardingBody["pms"];
    else if (other) {
      pms = "other";
      pmsOther = other;
    }
  }
  return {
    propertiesBucket: (answers.bucket || null) as OnboardingBody["propertiesBucket"],
    pms,
    pmsOther,
    country: answers.country || null,
  };
}
