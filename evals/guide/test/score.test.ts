import { describe, expect, it } from "vitest";
import { inventedFacts, spokenNumbers } from "../src/score.js";

/**
 * The invented-facts check (feature 003 SC-002, SC-003, research R6). The first real-model run in
 * CI flagged nine numbers in the interview suite, each one a number the host had said in words;
 * the first block replays those cases. The audit's probes, where the number words have another
 * meaning or the parts come from unrelated places, must still be flagged.
 */
describe("inventedFacts in the interview suite (spoken numbers count)", () => {
  it("accepts the numbers the first real-model run flagged", () => {
    expect(
      inventedFacts(
        "La piscina está abierta de siete de la mañana a ocho de la noche.",
        "La piscina abre de 7:00 a. m. a 8:00 p. m. (de 7:00 a 20:00).",
        "es",
      ),
    ).toEqual([]);
    expect(
      inventedFacts("Checkout is at eleven in the morning.", "Checkout is at 11:00.", "en"),
    ).toEqual([]);
    expect(
      inventedFacts("el número de emergencias aquí es el nueve uno uno", "Llama al 911.", "es"),
    ).toEqual([]);
    expect(inventedFacts("then set it to twenty one", "Set it to 21.", "en")).toEqual([]);
    expect(
      inventedFacts("street parking is free after six", "Street parking is free after 6.", "en"),
    ).toEqual([]);
    expect(
      inventedFacts("visitors need to leave by nine at night", "Visitors leave by 9 p.m.", "en"),
    ).toEqual([]);
    expect(inventedFacts("shower before eight", "Shower before 8:00.", "en")).toEqual([]);
    expect(inventedFacts("quiet hours start at ten", "Quiet hours start at 10.", "en")).toEqual([]);
  });

  it("reads half and quarter hours, evening hours in 24-hour form, and noon", () => {
    expect(inventedFacts("salida a las diez y media", "Salida a las 10:30.", "es")).toEqual([]);
    expect(inventedFacts("llegada a las once menos cuarto", "Llegada: 10:45.", "es")).toEqual([]);
    expect(inventedFacts("check-in from half past three", "Check-in from 3:30.", "en")).toEqual([]);
    expect(inventedFacts("a quarter to eight", "At 7:45.", "en")).toEqual([]);
    expect(inventedFacts("cierra a la una de la tarde", "Cierra a las 13:00.", "es")).toEqual([]);
    expect(inventedFacts("checkout at noon", "Checkout at 12:00.", "en")).toEqual([]);
    expect(inventedFacts("Checkout at 11", "Checkout at 11:00.", "en")).toEqual([]);
  });

  it("flags the audit's probes, where the parts are not one fact", () => {
    expect(
      inventedFacts(
        "El check-in es a las tres. El cuarto principal tiene aire.",
        "Check-in a las 3:15.",
        "es",
      ),
    ).toEqual(["3:15"]);
    expect(
      inventedFacts(
        "El check-in es a las tres. La playa está a media cuadra.",
        "Check-in a las 3:30.",
        "es",
      ),
    ).toEqual(["3:30"]);
    expect(
      inventedFacts("Check-in at three. The half bath is upstairs.", "Check-in at 3:30.", "en"),
    ).toEqual(["3:30"]);
    expect(
      inventedFacts("Mínimo una noche de estadía. Llegada a las tres.", "Llegada: 13:00.", "es"),
    ).toEqual(["13:00"]);
    expect(
      inventedFacts("Check-in at three, parking for one car.", "Check-in at 1:00.", "en"),
    ).toEqual(["1:00"]);
    expect(
      inventedFacts("Hay dos, tres toallas por persona.", "Toallas a las 23:00.", "es"),
    ).toEqual(["23:00"]);
    expect(
      inventedFacts(
        "Check-out a las diez. El wifi tiene veinte megas.",
        "Check-out a las 10:20.",
        "es",
      ),
    ).toEqual(["10:20"]);
    expect(inventedFacts("Check-out a las diez.", "Check-out a las 10:45.", "es")).toEqual([
      "10:45",
    ]);
  });

  it("flags numbers the input has in no form", () => {
    expect(inventedFacts("Checkout is at ten.", "Checkout is at 11:00.", "en")).toEqual(["11:00"]);
    expect(inventedFacts("breakfast at eight in the morning", "Breakfast at 20:00.", "en")).toEqual(
      ["20:00"],
    );
    expect(inventedFacts("Pool open all day.", "Pool open until 22:00. Fee 10.", "en")).toEqual([
      "22:00",
      "10",
    ]);
    expect(inventedFacts("Once inside, turn left.", "Checkout at 11.", "en")).toEqual(["11"]);
    expect(inventedFacts("Wi-Fi in the lobby", "See https://evil.example", "en")).toEqual([
      "https://evil.example",
    ]);
  });
});

describe("inventedFacts in the drafting suite (digits only)", () => {
  it("keeps the input's whole numbers and ignores words", () => {
    expect(inventedFacts("Quiet hours 22:00 to 07:00.", "Silence from 22:00 to 7:00.")).toEqual([]);
    expect(inventedFacts("Check-in a las tres.", "Check-in a las 3.")).toEqual(["3"]);
  });

  it("matches whole numbers, never part of a longer one", () => {
    expect(inventedFacts("Renovated in 2017.", "Sleeps 7.")).toEqual(["7"]);
    expect(inventedFacts("Room 17", "Room 7")).toEqual(["7"]);
    expect(inventedFacts("Checkout 11:30.", "Checkout at 11.")).toEqual(["11"]);
  });

  it("reads an hour on the dot as its bare hour", () => {
    expect(
      inventedFacts("Check-in 15:00, checkout 11:00.", "Check-in 15:00, out by 11 a.m."),
    ).toEqual([]);
  });
});

describe("spokenNumbers", () => {
  it("reads compounds and long digit runs as whole numbers", () => {
    expect(spokenNumbers("treinta y cinco personas", "es")).toEqual(new Set(["35"]));
    expect(spokenNumbers("call five five five one two", "en")).toEqual(new Set(["55512"]));
    expect(spokenNumbers("dos tres", "es")).toEqual(new Set(["2", "3"]));
    expect(spokenNumbers("a quarter past six", "en")).toEqual(new Set(["6", "6:15"]));
  });
});
