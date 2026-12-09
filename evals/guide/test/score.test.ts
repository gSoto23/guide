import { describe, expect, it } from "vitest";
import { inventedFacts, spelledNumbers } from "../src/score.js";

/**
 * The invented-facts check (feature 003 SC-002, SC-003). The first real-model run in CI flagged
 * nine numbers in the interview suite, every one a number the host had said in words; these cases
 * come from it (int-09, int-12, int-27, int-31, int-35).
 */
describe("inventedFacts", () => {
  it("accepts numbers the host said in words, written as digits", () => {
    expect(
      inventedFacts(
        "La piscina está abierta de siete de la mañana a ocho de la noche.",
        "La piscina abre de 7:00 a. m. a 8:00 p. m.",
        "es",
      ),
    ).toEqual([]);
    expect(
      inventedFacts("Checkout is at eleven in the morning.", "Checkout is at 11:00.", "en"),
    ).toEqual([]);
    expect(
      inventedFacts("el número de emergencias es el nueve uno uno", "Llama al 911.", "es"),
    ).toEqual([]);
    expect(inventedFacts("then set it to twenty one", "Set it to 21.", "en")).toEqual([]);
    expect(
      inventedFacts("visitors leave by nine at night", "Visitors leave by 9 p.m.", "en"),
    ).toEqual([]);
  });

  it("accepts an evening hour in its 24-hour form, and half hours", () => {
    expect(inventedFacts("cierra a las ocho de la noche", "Cierra a las 20:00.", "es")).toEqual([]);
    expect(inventedFacts("check-in from three thirty", "Check-in from 3:30.", "en")).toEqual([]);
    expect(inventedFacts("salida a las diez y media", "Salida a las 10:30.", "es")).toEqual([]);
  });

  it("still flags numbers the input does not have", () => {
    expect(inventedFacts("Checkout is at ten.", "Checkout is at 11:00.", "en")).toEqual(["11:00"]);
    expect(inventedFacts("breakfast at eight in the morning", "Breakfast at 20:00.", "en")).toEqual(
      ["20:00"],
    );
    expect(inventedFacts("Checkout at eleven.", "Checkout at 11:15.", "en")).toEqual(["11:15"]);
    expect(inventedFacts("Pool open all day.", "Pool open until 22:00. Fee 10.", "en")).toEqual([
      "22:00",
      "10",
    ]);
    expect(inventedFacts("Wi-Fi in the lobby", "See https://evil.example", "en")).toEqual([
      "https://evil.example",
    ]);
  });

  it("reads only the case's language, so English 'once' is not eleven", () => {
    expect(inventedFacts("Once inside, turn left.", "Checkout at 11:00.", "en")).toEqual(["11:00"]);
    expect(inventedFacts("Una vez adentro, a la izquierda.", "Gira a la izquierda.", "es")).toEqual(
      [],
    );
  });

  it("keeps numbers written as digits in the input", () => {
    expect(
      inventedFacts("Quiet hours 22:00 to 7:00.", "Silence from 22:00 to 7:00.", "en"),
    ).toEqual([]);
    expect(inventedFacts("Checkout 11", "Checkout at 11:00.", "en")).toEqual([]);
  });
});

describe("spelledNumbers", () => {
  it("reads compounds, digit runs, and quarter hours", () => {
    expect(spelledNumbers("treinta y cinco personas", "es")).toEqual(new Set(["30", "5", "35"]));
    expect(spelledNumbers("call five five five one two", "en")).toContain("55512");
    expect(spelledNumbers("a quarter past six", "en")).toEqual(new Set(["15", "6"]));
  });
});
