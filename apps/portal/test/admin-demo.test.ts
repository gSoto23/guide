import { describe, expect, it } from "vitest";
import { withDemo } from "../lib/admin/demo";

/** Spec 031b FR-021: «Incluir demo» asks the list for the demo rows; unticked, nothing changes. */
describe("withDemo", () => {
  it("adds includeDemo only when staff tick «Incluir demo»", () => {
    expect(withDemo("/api/v1/admin/payouts", false)).toBe("/api/v1/admin/payouts");
    expect(withDemo("/api/v1/admin/payouts", true)).toBe("/api/v1/admin/payouts?includeDemo=true");
    expect(withDemo("/api/v1/admin/collections?month=2026-11", true)).toBe(
      "/api/v1/admin/collections?month=2026-11&includeDemo=true",
    );
  });
});
