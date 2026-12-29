import { describe, expect, it } from "vitest";
import { stayDay, stayEnds, wholeTimes, yearIn, yearShown } from "../src/time-text.js";

describe("wholeTimes", () => {
  it.each([
    ["Vence hoy, 6:54 p. m.", "Vence hoy, 6:54 p. m."],
    ["18 dic 2026, 6:54 a. m.", "18 dic 2026, 6:54 a. m."],
    ["Dec 18, 2026, 6:54 PM", "Dec 18, 2026, 6:54 PM"],
    ["12/18/2026, 6:54:07 AM UTC", "12/18/2026, 6:54:07 AM UTC"],
    ["De 7:00 a. m. a 5:30 p. m.", "De 7:00 a. m. a 5:30 p. m."],
  ])("keeps the time in %j whole", (text, whole) => {
    expect(wholeTimes(text)).toBe(whole);
  });

  it.each(["18 dic 2026, 18:54", "Casa 3 a mano", "a 510 m · 2 amigos", "2 PMs"])(
    "leaves %j as it is",
    (text) => {
      expect(wholeTimes(text)).toBe(text);
    },
  );
});

describe("a date's year (spec 045 FR-B01)", () => {
  it("is named only for a date outside the year given", () => {
    expect(yearShown("2027-01-04", "2026")).toEqual({ year: "numeric" });
    expect(yearShown("2025-12-01", "2026")).toEqual({ year: "numeric" });
    expect(yearShown("2026-12-20", "2026")).toEqual({});
    expect(yearShown("2027-01-04")).toEqual({});
  });

  it.each([
    ["es", "short", "2026-12-20", "20 dic"],
    ["es", "short", "2027-01-04", "4 ene 2027"],
    ["es", "long", "2026-12-15", "Martes 15 de diciembre"],
    ["es", "long", "2027-01-04", "Lunes 4 de enero de 2027"],
    ["en", "short", "2027-01-04", "Jan 4, 2027"],
    ["en", "long", "2027-01-04", "Monday, January 4, 2027"],
  ] as const)("%s %s %s reads %j in 2026", (lang, form, date, text) => {
    expect(stayDay(date, lang, form, "2026")).toBe(text);
  });

  it("keeps each end of the Check-in row whole, so it breaks only at the arrow (FR-B03)", () => {
    const ends = stayEnds(
      {
        checkInDate: "2026-12-28",
        checkInTime: "15:00",
        checkoutDate: "2027-01-04",
        checkoutTime: null,
      },
      "es",
      "2026",
    );
    expect(ends).toEqual({ checkIn: "28\u00a0dic,\u00a015:00", checkout: "4\u00a0ene\u00a02027" });
  });
});

describe("this year in the house (follow-up after #157)", () => {
  const newYearsEveEvening = new Date("2027-01-01T01:30:00Z"); // 19:30 on 31 Dec in Costa Rica

  it("is the house's year, not UTC's, on the evening of 31 December", () => {
    expect(yearIn("America/Costa_Rica", newYearsEveEvening)).toBe("2026");
    expect(yearIn("Europe/Madrid", newYearsEveEvening)).toBe("2027");
  });

  it("is Costa Rica's year with no zone or an unknown one", () => {
    expect(yearIn(null, newYearsEveEvening)).toBe("2026");
    expect(yearIn(undefined, newYearsEveEvening)).toBe("2026");
    expect(yearIn("Mars/Olympus", newYearsEveEvening)).toBe("2026");
  });
});
