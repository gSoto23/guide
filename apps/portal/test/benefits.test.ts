import { describe, expect, it } from "vitest";
import { extensionRange, isExtensionInRange, missingNotice } from "@/lib/benefits";

describe("Benefits code helpers (spec 028 US6, T042)", () => {
  it("allows the day after checkout to checkout + 30", () => {
    expect(extensionRange("2026-12-14", "2027-01-13")).toEqual({
      min: "2026-12-15",
      max: "2027-01-13",
    });
    expect(isExtensionInRange("2026-12-15", "2026-12-14", "2027-01-13")).toBe(true);
    expect(isExtensionInRange("2027-01-13", "2026-12-14", "2027-01-13")).toBe(true);
    expect(isExtensionInRange("2026-12-14", "2026-12-14", "2027-01-13")).toBe(false);
    expect(isExtensionInRange("2027-01-14", "2026-12-14", "2027-01-13")).toBe(false);
    expect(isExtensionInRange("", "2026-12-14", "2027-01-13")).toBe(false);
  });

  it("links to «Editar datos de la casa» only when the house data can help", () => {
    expect(missingNotice("no_pin")).toEqual({ key: "no_pin", editHouse: true });
    expect(missingNotice("no_country")).toEqual({ key: "no_country", editHouse: true });
    for (const missing of ["not_a_stay", "past_stay"] as const) {
      expect(missingNotice(missing).editHouse).toBe(false);
    }
  });
});
