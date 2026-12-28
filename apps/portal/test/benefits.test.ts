import { describe, expect, it } from "vitest";
import { missingNotice } from "@/lib/benefits";

describe("Benefits code helpers (spec 028 US6, T042)", () => {
  it("links to «Editar datos de la casa» only when the house data can help", () => {
    expect(missingNotice("no_pin")).toEqual({ key: "no_pin", editHouse: true });
    expect(missingNotice("no_country")).toEqual({ key: "no_country", editHouse: true });
    for (const missing of ["not_a_stay", "past_stay"] as const) {
      expect(missingNotice(missing).editHouse).toBe(false);
    }
  });
});
