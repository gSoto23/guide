import { describe, expect, it } from "vitest";
import { MAX_TYPED_CODE_LENGTH, normaliseCodeInput, typedCodeForAudit } from "../../src/index.js";

describe("typed codes in Validar (spec 029 FR-010)", () => {
  it("gives 8 symbols the business's prefix", () => {
    expect(normaliseCodeInput("7k3q m9xa", { prefix: "LF" })).toBe("LF-7K3Q-M9XA");
    expect(normaliseCodeInput("7K3Q-M9XA", { prefix: "CR" })).toBe("CR-7K3Q-M9XA");
  });

  it("keeps the prefix of a whole code over the business's", () => {
    expect(normaliseCodeInput("tam-7k3q-m9xa", { prefix: "LF" })).toBe("TAM-7K3Q-M9XA");
    expect(normaliseCodeInput("CR 7K3Q M9XA", { prefix: "LF" })).toBe("CR-7K3Q-M9XA");
  });

  it("refuses what cannot be a code", () => {
    for (const input of ["", "7K3Q", "7K3QM9X0", "LF-7K3Q-M9XAA", "L-7K3Q-M9XA", "12-7K3Q-M9XA"]) {
      expect(normaliseCodeInput(input, { prefix: "LF" })).toBeNull();
    }
    expect(normaliseCodeInput(`LF-7K3Q-M9XA${" ".repeat(40)}`, { prefix: "LF" })).toBeNull();
  });

  it("keeps at most 32 characters of unknown input", () => {
    expect(typedCodeForAudit("  abc  ")).toBe("abc");
    expect(typedCodeForAudit("x".repeat(40))).toHaveLength(MAX_TYPED_CODE_LENGTH);
  });
});
