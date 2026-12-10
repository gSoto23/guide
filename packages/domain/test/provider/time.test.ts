import { describe, expect, it } from "vitest";
import { businessTimeZone } from "../../src/provider/time.js";

describe("businessTimeZone (spec 029 R16)", () => {
  it("uses the country's first zone, Costa Rica's by default", () => {
    expect(businessTimeZone("CR")).toBe("America/Costa_Rica");
    expect(businessTimeZone("pa")).toBe("America/Panama");
    expect(businessTimeZone("ZZ")).toBe("America/Costa_Rica");
  });
});
