import { describe, expect, it } from "vitest";
import {
  MissingHolidayYear,
  addBusinessDays,
  costaRicaDate,
  hasHolidayYear,
  isBusinessDay,
  lastBusinessDayOfMonth,
} from "../../src/index.js";

describe("Costa Rica business days (spec 031 FR-021)", () => {
  it("skips weekends and holidays", () => {
    expect(isBusinessDay("2026-12-10")).toBe(true);
    expect(isBusinessDay("2026-12-12")).toBe(false);
    expect(isBusinessDay("2026-12-13")).toBe(false);
    expect(isBusinessDay("2026-12-01")).toBe(false);
    expect(isBusinessDay("2026-08-31")).toBe(false);
  });

  it("skips Holy Thursday and Good Friday", () => {
    expect(isBusinessDay("2026-04-01")).toBe(true);
    expect(isBusinessDay("2026-04-02")).toBe(false);
    expect(isBusinessDay("2026-04-03")).toBe(false);
    expect(isBusinessDay("2027-03-25")).toBe(false);
    expect(isBusinessDay("2027-03-26")).toBe(false);
  });

  it("counts across the year end", () => {
    expect(addBusinessDays("2026-12-24", 1)).toBe("2026-12-28");
    expect(addBusinessDays("2026-12-31", 1)).toBe("2027-01-04");
  });

  it("puts a share of 2 November 2026 on 7 January 2027, hand-counted", () => {
    expect(addBusinessDays("2026-11-02", 45)).toBe("2027-01-07");
  });

  it("finds the last business day of a month", () => {
    expect(lastBusinessDayOfMonth("2026-12")).toBe("2026-12-31");
    expect(lastBusinessDayOfMonth("2027-01")).toBe("2027-01-29");
    expect(lastBusinessDayOfMonth("2026-08")).toBe("2026-08-28");
  });

  it("refuses a year with no holiday list instead of guessing", () => {
    expect(hasHolidayYear(2027)).toBe(true);
    expect(hasHolidayYear(2028)).toBe(false);
    expect(() => isBusinessDay("2028-01-03")).toThrow(MissingHolidayYear);
    expect(() => addBusinessDays("2027-12-20", 45)).toThrow(MissingHolidayYear);
  });

  it("reads an instant's date in Costa Rica (UTC−6)", () => {
    expect(costaRicaDate(new Date("2026-12-01T05:59:00Z"))).toBe("2026-11-30");
    expect(costaRicaDate(new Date("2026-12-01T06:00:00Z"))).toBe("2026-12-01");
  });
});
