import { describe, expect, it } from "vitest";
import { printAddress } from "../../src/properties/address.js";

describe("printAddress (spec 026, research R12)", () => {
  it("prints a Costa Rica house in the local order with a one-line copy", () => {
    expect(
      printAddress({
        addressLine1: "200 m sur de la plaza, casa verde",
        city: "Puntarenas",
        region: "Puntarenas",
        postalCode: "60110",
        districtCode: "60110",
        districtName: "Cóbano",
      }),
    ).toEqual({
      printed: "200 m sur de la plaza, casa verde\nCóbano, Puntarenas, Puntarenas, 60110",
      copyLine: "200 m sur de la plaza, casa verde; Cóbano, Puntarenas, Puntarenas, 60110",
    });
  });

  it("prints the area alone when otras señas are empty", () => {
    expect(
      printAddress({
        city: "San José",
        region: "San José",
        districtCode: "10105",
        districtName: "Zapote",
        postalCode: "10105",
      }),
    ).toEqual({
      printed: "Zapote, San José, San José, 10105",
      copyLine: "Zapote, San José, San José, 10105",
    });
  });

  it("keeps the earlier join for other houses", () => {
    expect(
      printAddress({ addressLine1: "Calle 5", addressUnit: "Apto 2", city: "Mérida" }),
    ).toEqual({ printed: "Calle 5, Apto 2, Mérida", copyLine: "Calle 5, Apto 2, Mérida" });
    expect(printAddress({})).toBeNull();
  });
});
