import { describe, expect, it } from "vitest";
import { onboardingBodySchema } from "@guidesk/contracts";
import { NO_ANSWERS, onboardingBody, PMS_CHOICES } from "../lib/onboarding";

describe("onboarding's answers (spec 041 FR-003)", () => {
  it("sends nothing answered as nulls, which the API accepts", () => {
    const body = onboardingBody(NO_ANSWERS);
    expect(body).toEqual({ propertiesBucket: null, pms: null, pmsOther: null, country: null });
    expect(onboardingBodySchema.safeParse(body).success).toBe(true);
  });

  it("sends «No» as no program", () => {
    expect(onboardingBody({ ...NO_ANSWERS, usesPms: "no" }).pms).toBe("none");
  });

  it("sends «Sí» with no program chosen as null, never an error", () => {
    const body = onboardingBody({ ...NO_ANSWERS, usesPms: "yes" });
    expect(body.pms).toBeNull();
    expect(onboardingBodySchema.safeParse(body).success).toBe(true);
  });

  it("sends the chosen program, and «Otro» with its name", () => {
    const answers = { ...NO_ANSWERS, bucket: "3_10", usesPms: "yes" as const, country: "CR" };
    expect(onboardingBody({ ...answers, pms: "hostaway" })).toEqual({
      propertiesBucket: "3_10",
      pms: "hostaway",
      pmsOther: null,
      country: "CR",
    });
    const other = onboardingBody({ ...answers, pms: "other", pmsOther: "  Mi sistema  " });
    expect(other).toMatchObject({ pms: "other", pmsOther: "Mi sistema" });
    expect(onboardingBodySchema.safeParse(other).success).toBe(true);
  });

  it("sends «Otro» with no name as null, since the API needs the name", () => {
    const body = onboardingBody({ ...NO_ANSWERS, usesPms: "yes", pms: "other", pmsOther: " " });
    expect(body).toMatchObject({ pms: null, pmsOther: null });
    expect(onboardingBodySchema.safeParse(body).success).toBe(true);
  });

  it("ignores a program left over from «Sí» once the answer is «No»", () => {
    expect(onboardingBody({ ...NO_ANSWERS, usesPms: "no", pms: "guesty" }).pms).toBe("none");
  });

  it("lists every program for «Sí» but «No uso ninguno», with «Otro» last", () => {
    expect(PMS_CHOICES).not.toContain("none");
    expect(PMS_CHOICES.at(-1)).toBe("other");
  });
});
