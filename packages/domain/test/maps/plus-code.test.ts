import { describe, expect, it } from "vitest";
import { encodePlusCode } from "../../src/maps/plus-code.js";

describe("encodePlusCode (spec 026, research R6)", () => {
  // Reference vectors from the Open Location Code test data (encoding.csv, 10 digits).
  it.each([
    [20.3700625, 2.7821875, "7FG49QCJ+2V"],
    [47.0000625, 8.0000625, "8FVC2222+22"],
    [-41.2730625, 174.7859375, "4VCPPQGP+Q9"],
    [-89.9999375, -179.9999375, "22222222+22"],
  ])("encodes %f, %f as %s", (lat, lng, code) => {
    expect(encodePlusCode(lat, lng)).toBe(code);
  });

  it("clips the north pole and wraps longitude", () => {
    expect(encodePlusCode(90, 0)).toBe(encodePlusCode(89.99999, 0));
    expect(encodePlusCode(10, 190)).toBe(encodePlusCode(10, -170));
  });
});
