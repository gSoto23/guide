import { describe, expect, it } from "vitest";
import { canShareKind, FIXED_BLOCK_KIND, keepsFixedFirst } from "../../src/guides/blocks.js";

/** Spec 032b research R3 and R4: the fixed first block and which blocks can be shared. */
describe("guide builder blocks", () => {
  const sections = [
    { id: "a", kind: "arrival" as const },
    { id: "w", kind: "wifi" as const },
    { id: "c", kind: "custom" as const },
  ];

  it("keeps «Bienvenida y check-in» first", () => {
    expect(FIXED_BLOCK_KIND).toBe("arrival");
    expect(keepsFixedFirst(["a", "c", "w"], sections)).toBe(true);
    expect(keepsFixedFirst(["w", "a", "c"], sections)).toBe(false);
  });

  it("accepts any order when a guide has no arrival block", () => {
    expect(keepsFixedFirst(["c", "w"], sections.slice(1))).toBe(true);
  });

  it("shares standard blocks other than the fixed one", () => {
    expect(canShareKind("house_rules")).toBe(true);
    expect(canShareKind("wifi")).toBe(true);
    expect(canShareKind("arrival")).toBe(false);
    expect(canShareKind("custom")).toBe(false);
  });
});
