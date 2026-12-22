import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderCrDivisions } from "../../scripts/cr-divisions-render.ts";
import {
  CR_PROVINCES,
  crPostalCode,
  findCrDistrict,
  matchCrDistrict,
  placeLine,
  printHouseAddress,
} from "../../src/properties/cr-divisions.js";

const districts = CR_PROVINCES.flatMap((p) => p.cantons.flatMap((c) => c.districts));

describe("Costa Rica divisions (spec 026, research R11)", () => {
  it("is the generated form of the checked-in CSV", () => {
    const csv = readFileSync(new URL("../../data/cr-divisions.csv", import.meta.url), "utf8");
    const generated = readFileSync(
      new URL("../../src/properties/cr-divisions-data.ts", import.meta.url),
      "utf8",
    );
    expect(generated).toBe(renderCrDivisions(csv));
  });

  it("has 7 provincias, 84 cantones and 494 distritos with unique codes", () => {
    expect(CR_PROVINCES).toHaveLength(7);
    expect(CR_PROVINCES.flatMap((p) => p.cantons)).toHaveLength(84);
    expect(districts).toHaveLength(494);
    expect(new Set(districts.map((d) => d.code)).size).toBe(494);
  });

  it("nests every distrito inside its cantón and provincia", () => {
    for (const province of CR_PROVINCES) {
      expect(province.code).toMatch(/^[1-7]$/);
      for (const canton of province.cantons) {
        expect(canton.code.startsWith(province.code)).toBe(true);
        for (const district of canton.districts) {
          expect(district.code).toMatch(/^\d{5}$/);
          expect(district.code.startsWith(canton.code)).toBe(true);
        }
      }
    }
  });

  it("finds a distrito by code, with its postal code", () => {
    const zapote = findCrDistrict("10105");
    expect(zapote?.district.name).toBe("Zapote");
    expect(zapote?.canton.name).toBe("San José");
    expect(zapote?.province.name).toBe("San José");
    expect(crPostalCode("10105")).toBe("10105");
    expect(findCrDistrict("60109")).toBeUndefined();
    expect(findCrDistrict("61201")?.canton.name).toBe("Monteverde");
    expect(crPostalCode("99999")).toBeUndefined();
  });

  it("matches CSV names without accents or case, and either half of a double name", () => {
    expect(matchCrDistrict("san jose", "SAN JOSE", "zapote")).toBe("10105");
    expect(matchCrDistrict("Cartago", "Cartago", "San Francisco")).toBe("30105");
    expect(matchCrDistrict("Cartago", "Cartago", "Aguacaliente o San Francisco")).toBe("30105");
    expect(matchCrDistrict("Cartago", "Paraíso", "Zapote")).toBeUndefined();
  });

  it("prints a house address with the distrito's name from the list", () => {
    expect(
      printHouseAddress({
        addressLine1: "200 m norte de la iglesia",
        city: "San José",
        region: "San José",
        postalCode: "10105",
        districtCode: "10105",
      }),
    ).toEqual({
      printed: "200 m norte de la iglesia\nZapote, San José, San José, 10105",
      copyLine: "200 m norte de la iglesia; Zapote, San José, San José, 10105",
    });
    expect(printHouseAddress({ addressLine1: "Calle 1", city: "Tamarindo" })?.printed).toBe(
      "Calle 1, Tamarindo",
    );
  });
});

describe("placeLine (spec 041 FR-023)", () => {
  it("names a distrito called like its cantón once", () => {
    expect(placeLine("10201", ["Escazú"])).toBe("Escazú");
    expect(placeLine("10202", [])).toBe("San Antonio, Escazú");
  });

  it("falls back to the parts given, each name once, and to null", () => {
    expect(placeLine(null, ["Sámara", " samara ", "Guanacaste"])).toBe("Sámara, Guanacaste");
    expect(placeLine("99999", ["Sámara"])).toBe("Sámara");
    expect(placeLine(null, [null, " "])).toBeNull();
  });
});
