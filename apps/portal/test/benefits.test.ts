import { describe, expect, it } from "vitest";
import { addDays, extensionRange, isExtensionInRange, missingNotice } from "@/lib/benefits";

describe("Benefits code helpers (spec 028 US6, T042)", () => {
  it("allows the day after checkout to checkout + 30", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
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
    expect(missingNotice("no_district")).toEqual({ key: "no_district", editHouse: true });
    expect(missingNotice("no_zone")).toEqual({ key: "no_zone", editHouse: true });
    for (const missing of ["outside_costa_rica", "not_a_stay", "past_stay"] as const) {
      expect(missingNotice(missing).editHouse).toBe(false);
    }
  });
});
