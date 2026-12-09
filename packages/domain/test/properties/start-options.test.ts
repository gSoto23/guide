import { describe, expect, it } from "vitest";
import { orderStartOptions } from "../../src/properties/start-options.js";

const options = (input: Parameters<typeof orderStartOptions>[0]) =>
  orderStartOptions(input).map((option) => option.option);

describe("starting options (FR-008)", () => {
  it("puts listing text first for individual hosts", () => {
    const result = orderStartOptions({ path: "individual" });
    expect(result[0]).toEqual({ option: "listing", recommended: true });
    expect(result.slice(1).every((option) => !option.recommended)).toBe(true);
  });

  it("puts CSV first for managers", () => {
    expect(options({ path: "manager" })[0]).toBe("csv");
  });

  it("offers every path, with a blank start last", () => {
    expect(options({ path: "manager" })).toEqual(["csv", "listing", "blank"]);
    expect(options({ path: "individual" }).at(-1)).toBe("blank");
    expect(options({ path: "manager" }).at(-1)).toBe("blank");
  });
});
