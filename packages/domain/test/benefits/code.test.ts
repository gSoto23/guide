import { describe, expect, it } from "vitest";
import {
  BENEFIT_CODE_ALPHABET,
  BENEFIT_CODE_PATTERN,
  formatBenefitCodeForSpeech,
  maskBenefitCode,
  parseBenefitCode,
} from "../../src/index.js";

/** Spec 028 FR-002, FR-005 and ADR-0014: the code's alphabet, format and typed input. */
describe("benefit code format", () => {
  it("uses the 30 symbols without look-alikes", () => {
    expect(BENEFIT_CODE_ALPHABET).toBe("23456789ABCDEFGHJKMNPQRSTVWXYZ");
    expect(new Set(BENEFIT_CODE_ALPHABET).size).toBe(30);
    for (const symbol of "01ILOU") expect(BENEFIT_CODE_ALPHABET).not.toContain(symbol);
  });

  it("matches a prefix of 2 or 3 letters and two groups of 4 symbols", () => {
    expect(BENEFIT_CODE_PATTERN.test("LF-7K3Q-M9XA")).toBe(true);
    expect(BENEFIT_CODE_PATTERN.test("ARN-7K3Q-M9XA")).toBe(true);
    expect(BENEFIT_CODE_PATTERN.test("LF-7K3Q-M9X")).toBe(false);
    expect(BENEFIT_CODE_PATTERN.test("LF-7K3Q-M9XO")).toBe(false);
    expect(BENEFIT_CODE_PATTERN.test("L-7K3Q-M9XA")).toBe(false);
  });
});

describe("parseBenefitCode", () => {
  const prefixes = ["LF", "ARN"];

  it("normalizes case, spaces and dashes", () => {
    for (const input of [
      "lf-7k3q-m9xa",
      "LF 7K3Q M9XA",
      "lf7k3qm9xa",
      " LF-7K3Q M9XA ",
      "LF—7K3Q–M9XA",
    ]) {
      expect(parseBenefitCode(input, prefixes)).toEqual({ ok: true, code: "LF-7K3Q-M9XA" });
    }
    expect(parseBenefitCode("arn7k3qm9xa", prefixes)).toEqual({ ok: true, code: "ARN-7K3Q-M9XA" });
  });

  it("refuses input that cannot be a code before any lookup", () => {
    for (const input of [
      "",
      "LF-7K3Q",
      "LF-7K3Q-M9XA2",
      "LF-7K3Q-M9X0",
      "LF-7K3Q-M9X1",
      "LF-IK3Q-M9XA",
      "LF-7K3Q-M9XU",
      "12-7K3Q-M9XA",
    ]) {
      expect(parseBenefitCode(input, prefixes)).toEqual({ ok: false, error: "format" });
    }
  });

  it("refuses an unknown zone prefix", () => {
    expect(parseBenefitCode("ZZ-7K3Q-M9XA", prefixes)).toEqual({
      ok: false,
      error: "unknown_prefix",
    });
  });
});

describe("formatBenefitCodeForSpeech", () => {
  it("spells each character, pausing between groups", () => {
    expect(formatBenefitCodeForSpeech("LF-7K3Q-M9XA")).toBe("L F, 7 K 3 Q, M 9 X A");
  });
});

/** Spec 033 FR-032: staff lists show the zone prefix and the last four symbols only. */
describe("maskBenefitCode", () => {
  it("keeps the prefix and the last group", () => {
    expect(maskBenefitCode("LF-ABCD-7KQ2")).toBe("LF-••••-7KQ2");
    expect(maskBenefitCode("CRS-2345-6789")).toBe("CRS-••••-6789");
  });

  it("hides anything that is not a code", () => {
    expect(maskBenefitCode("not a code")).toBe("••••");
  });
});
