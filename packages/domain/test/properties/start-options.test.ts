import { describe, expect, it } from "vitest";
import { orderStartOptions } from "../../src/properties/start-options.js";

describe("starting options (FR-008, spec 032b US6)", () => {
  it("offers «A mano» and «Con la plantilla», never the listing", () => {
    for (const path of ["individual", "manager"] as const) {
      expect(orderStartOptions({ path }).map((entry) => entry.option)).toEqual(["blank", "csv"]);
    }
  });

  it("recommends the template to managers and starting by hand to the rest", () => {
    expect(orderStartOptions({ path: "manager" })).toEqual([
      { option: "blank", recommended: false },
      { option: "csv", recommended: true },
    ]);
    expect(orderStartOptions({ path: "individual" })).toEqual([
      { option: "blank", recommended: true },
      { option: "csv", recommended: false },
    ]);
  });
});
