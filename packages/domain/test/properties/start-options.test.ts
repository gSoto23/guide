import { describe, expect, it } from "vitest";
import { orderStartOptions } from "../../src/properties/start-options.js";

const allBuilt = { available: ["listing", "csv", "blank"] as const };
const options = (input: Parameters<typeof orderStartOptions>[0]) =>
  orderStartOptions(input).map((option) => option.option);

describe("starting options (FR-008)", () => {
  it("puts listing text first for individual hosts", () => {
    const result = orderStartOptions({ ...allBuilt, path: "individual" });
    expect(result[0]).toEqual({ option: "listing", recommended: true });
    expect(result.slice(1).every((option) => !option.recommended)).toBe(true);
  });

  it("puts CSV first for managers", () => {
    expect(options({ ...allBuilt, path: "manager" })[0]).toBe("csv");
  });

  it("always offers a blank start, last", () => {
    expect(options({ ...allBuilt, path: "individual" }).at(-1)).toBe("blank");
    expect(options({ ...allBuilt, path: "manager" }).at(-1)).toBe("blank");
  });

  it("leaves out paths that are not available yet", () => {
    expect(options({ available: ["listing", "blank"], path: "manager" })).toEqual([
      "listing",
      "blank",
    ]);
  });
});
