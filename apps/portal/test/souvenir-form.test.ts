import { describe, expect, it } from "vitest";
import type { SouvenirView } from "@guidesk/contracts";
import {
  parseWhole,
  souvenirBody,
  souvenirFormErrors,
  souvenirGroups,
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

  it("groups the catalog by shop, by name, with empty shops in the network and old shops out", () => {
    const item = (id: string, shop: SouvenirView["shop"]): SouvenirView => ({
      id,
      name: `Souvenir ${id}`,
      shop,
      points: 60,
      costCrc: 3800,
      active: true,
      imageId: null,
      imageUrl: null,
      revision: 1,
    });
    const guayabo = { id: "g", name: "Artesanía El Guayabo", status: "active" as const };
    const vieja = { id: "v", name: "Bazar Viejo", status: "out" as const };
    const groups = souvenirGroups(
      [item("1", guayabo), item("2", vieja), item("3", guayabo)],
      [
        { id: "g", name: "Artesanía El Guayabo" },
        { id: "c", name: "Café y Cacao La Loma" },
      ],
      "es",
    );
    expect(groups.map((group) => [group.shop.name, group.total, group.out, group.addable])).toEqual(
      [
        ["Artesanía El Guayabo", 2, false, true],
        ["Bazar Viejo", 1, true, false],
        ["Café y Cacao La Loma", 0, false, true],
      ],
    );
  });
});
