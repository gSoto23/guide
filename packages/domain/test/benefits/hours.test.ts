import { describe, expect, it } from "vitest";
import { groupHours, summarizeHours } from "../../src/benefits/hours.js";
import type { BusinessHours, HoursRange } from "../../src/network/index.js";

/** Spec 036b T047 (FR-017): a business's week, grouped, and when it next opens or closes. */
const CR = "America/Costa_Rica"; // UTC−6, no daylight saving.

const week = (ranges: Partial<Record<keyof BusinessHours, HoursRange[]>>): BusinessHours => ({
  mon: [],
  tue: [],
  wed: [],
  thu: [],
  fri: [],
  sat: [],
  sun: [],
  ...ranges,
});
const day = (open: string, close: string): HoursRange[] => [{ open, close }];
/** A Costa Rica wall-clock time in the week of Monday 14 December 2026. */
const at = (date: number, time: string) => new Date(`2026-12-${date}T${time}:00-06:00`);

const office = week({
  mon: day("08:00", "17:00"),
  tue: day("08:00", "17:00"),
  wed: day("08:00", "17:00"),
  thu: day("08:00", "17:00"),
  fri: day("08:00", "17:00"),
  sat: day("09:00", "13:00"),
});

describe("summarizeHours (spec 036b FR-017)", () => {
  it("groups matching days in a row, and closed days", () => {
    const summary = summarizeHours(office, CR, at(15, "10:00"))!;
    expect(summary.groups).toEqual([
      { days: ["mon", "tue", "wed", "thu", "fri"], ranges: day("08:00", "17:00") },
      { days: ["sat"], ranges: day("09:00", "13:00") },
      { days: ["sun"], ranges: "closed" },
    ]);
    // A2's one line uses the same groups (V1 FD 35).
    expect(groupHours(office)).toEqual(summary.groups);
  });

  it("makes one group of a week with the same hours every day", () => {
    const daily = day("07:00", "17:00");
    const every = week({
      mon: daily,
      tue: daily,
      wed: daily,
      thu: daily,
      fri: daily,
      sat: daily,
      sun: daily,
    });
    expect(summarizeHours(every, CR, at(15, "10:00"))!.groups).toEqual([
      { days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], ranges: daily },
    ]);
  });

  it("keeps two ranges in a day, sorted, and tells the gap's next opening", () => {
    const split = week({
      tue: [
        { open: "14:00", close: "18:00" },
        { open: "08:00", close: "12:00" },
      ],
    });
    const summary = summarizeHours(split, CR, at(15, "12:30"))!;
    expect(summary.groups[1]).toEqual({
      days: ["tue"],
      ranges: [
        { open: "08:00", close: "12:00" },
        { open: "14:00", close: "18:00" },
      ],
    });
    expect(summary.next).toEqual({ kind: "opens", day: "today", time: "14:00" });
  });

  it("says when it closes today, opens later today, tomorrow or on a weekday", () => {
    expect(summarizeHours(office, CR, at(15, "10:00"))!.next).toEqual({
      kind: "closes",
      day: "today",
      time: "17:00",
    });
    expect(summarizeHours(office, CR, at(15, "06:30"))!.next).toEqual({
      kind: "opens",
      day: "today",
      time: "08:00",
    });
    expect(summarizeHours(office, CR, at(15, "18:00"))!.next).toEqual({
      kind: "opens",
      day: "tomorrow",
      time: "08:00",
    });
    // Saturday after 13:00: closed Sunday, so Monday.
    expect(summarizeHours(office, CR, at(19, "15:00"))!.next).toEqual({
      kind: "opens",
      day: "mon",
      time: "08:00",
    });
    // Only on Mondays, asked on a Monday after closing: next Monday.
    const mondays = week({ mon: day("08:00", "12:00") });
    expect(summarizeHours(mondays, CR, at(14, "13:00"))!.next).toEqual({
      kind: "opens",
      day: "mon",
      time: "08:00",
    });
  });

  it("follows a range past midnight", () => {
    const bar = week({ fri: day("18:00", "02:00") });
    expect(summarizeHours(bar, CR, at(18, "23:00"))!.next).toEqual({
      kind: "closes",
      day: "tomorrow",
      time: "02:00",
    });
    expect(summarizeHours(bar, CR, at(19, "01:00"))!.next).toEqual({
      kind: "closes",
      day: "today",
      time: "02:00",
    });
    expect(summarizeHours(bar, CR, at(19, "03:00"))!.next).toEqual({
      kind: "opens",
      day: "fri",
      time: "18:00",
    });
  });

  it("reads the clock in the house's time zone", () => {
    // 23:30 on Tuesday in Costa Rica.
    const instant = at(15, "23:30");
    expect(summarizeHours(office, CR, instant)!.next).toEqual({
      kind: "opens",
      day: "tomorrow",
      time: "08:00",
    });
    // The same instant is 06:30 on Wednesday in Madrid: it opens today.
    expect(summarizeHours(office, "Europe/Madrid", instant)!.next).toEqual({
      kind: "opens",
      day: "today",
      time: "08:00",
    });
  });

  it("is null without hours", () => {
    expect(summarizeHours(null, CR, at(15, "10:00"))).toBeNull();
    expect(summarizeHours(week({}), CR, at(15, "10:00"))).toBeNull();
  });
});
