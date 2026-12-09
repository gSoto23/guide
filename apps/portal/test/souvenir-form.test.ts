import { describe, expect, it } from "vitest";
import {
  parseWhole,
  souvenirBody,
  souvenirFormErrors,
  type SouvenirFormState,
} from "../lib/admin/souvenirs";

const FORM: SouvenirFormState = {
  shopId: "s1",
  name: " Taza de cerámica ",
  points: "120",
  costCrc: "2 500",
  active: true,
  imageId: null,
  imageUrl: null,
};

/** The souvenir form's rules (spec 027 US5 scenario 5). */
describe("souvenir form", () => {
  it("reads whole numbers with spaces as grouping and refuses decimal marks", () => {
    expect(parseWhole("2 500")).toBe(2500);
    expect(parseWhole("1 000 000")).toBe(1_000_000);
    expect(parseWhole("2.500")).toBeNull();
    expect(parseWhole("2,5")).toBeNull();
    expect(parseWhole("-3")).toBeNull();
    expect(parseWhole("")).toBeNull();
  });

  it("refuses points and costs outside their limits", () => {
    expect(souvenirFormErrors(FORM)).toEqual({});
    expect(souvenirFormErrors({ ...FORM, points: "0", costCrc: "1000001" })).toEqual({
      points: ["points_range"],
      costCrc: ["cost_range"],
    });
    expect(souvenirFormErrors({ ...FORM, points: "100001" }).points).toEqual(["points_range"]);
    expect(souvenirFormErrors({ ...FORM, name: "  ", shopId: "" })).toEqual({
      name: ["required"],
      shopId: ["required"],
    });
  });

  it("sends trimmed text and numbers", () => {
    expect(souvenirBody(FORM)).toEqual({
      shopId: "s1",
      name: "Taza de cerámica",
      points: 120,
      costCrc: 2500,
      active: true,
      imageId: null,
    });
  });
});
