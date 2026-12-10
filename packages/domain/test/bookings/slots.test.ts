import { describe, expect, it } from "vitest";
import type { BusinessHours } from "../../src/network/index.js";
import { bookingDays, bookingDeadlines, bookingTimes } from "../../src/bookings/slots.js";

const ZONE = "America/Costa_Rica"; // UTC-6 all year
const split = [
  { open: "11:00", close: "15:00" },
  { open: "18:00", close: "22:00" },
];
// Closed on Monday; Sunday's single range runs past midnight.
const HOURS: BusinessHours = {
  mon: [],
  tue: split,
  wed: split,
  thu: split,
  fri: split,
  sat: split,
  sun: [{ open: "20:00", close: "02:00" }],
};
/** Thursday 10 December 2026 at a Costa Rica clock time. */
const thursdayAt = (time: string) => new Date(`2026-12-10T${time}:00-06:00`);
const WEEK = { firstDay: "2026-12-08", lastDay: "2026-12-15" };

describe("bookingDays (spec 030 FR-005, research D4)", () => {
  it("lists today to the code's last day, open days only", () => {
    expect(bookingDays(HOURS, WEEK, true, thursdayAt("15:00"), ZONE)).toEqual([
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-15",
    ]);
  });

  it("starts at the code's first day when that is later than today", () => {
    const window = { firstDay: "2026-12-12", lastDay: "2026-12-13" };
    expect(bookingDays(HOURS, window, true, thursdayAt("15:00"), ZONE)).toEqual([
      "2026-12-12",
      "2026-12-13",
    ]);
  });

  it("drops today once it has no time left", () => {
    expect(bookingDays(HOURS, WEEK, true, thursdayAt("21:20"), ZONE)[0]).toBe("2026-12-11");
  });

  it("without a time, offers today only while its first opening is 30 minutes away", () => {
    expect(bookingDays(HOURS, WEEK, false, thursdayAt("10:30"), ZONE)[0]).toBe("2026-12-10");
    expect(bookingDays(HOURS, WEEK, false, thursdayAt("10:45"), ZONE)[0]).toBe("2026-12-11");
  });
});

describe("bookingTimes (spec 030 FR-005, research D4)", () => {
  it("steps every 15 minutes within each range, closing time excluded", () => {
    const times = bookingTimes(HOURS, "2026-12-11", WEEK, thursdayAt("15:00"), ZONE);
    expect(times).toHaveLength(32);
    expect(times.slice(0, 2)).toEqual(["11:00", "11:15"]);
    expect(times).toContain("14:45");
    expect(times).not.toContain("15:00");
    expect(times.at(-1)).toBe("21:45");
  });

  it("starts an odd opening at the next quarter hour", () => {
    const odd = { ...HOURS, fri: [{ open: "08:10", close: "09:00" }] };
    expect(bookingTimes(odd, "2026-12-11", WEEK, thursdayAt("15:00"), ZONE)).toEqual([
      "08:15",
      "08:30",
      "08:45",
    ]);
  });

  it("starts today's times at least 30 minutes from now", () => {
    expect(bookingTimes(HOURS, "2026-12-10", WEEK, thursdayAt("18:20"), ZONE)[0]).toBe("19:00");
    expect(bookingTimes(HOURS, "2026-12-10", WEEK, thursdayAt("18:30"), ZONE)[0]).toBe("19:00");
  });

  it("gives a range past midnight to the day it opens", () => {
    const times = bookingTimes(HOURS, "2026-12-13", WEEK, thursdayAt("15:00"), ZONE);
    expect(times).toHaveLength(24);
    expect(times.slice(15, 17)).toEqual(["23:45", "00:00"]);
    expect(times.at(-1)).toBe("01:45");
  });

  it("leaves out times after the code ends, and dates outside the window", () => {
    const window = { firstDay: "2026-12-08", lastDay: "2026-12-13" };
    expect(bookingTimes(HOURS, "2026-12-13", window, thursdayAt("15:00"), ZONE).at(-1)).toBe(
      "23:45",
    );
    expect(bookingTimes(HOURS, "2026-12-16", WEEK, thursdayAt("15:00"), ZONE)).toEqual([]);
    expect(bookingTimes(HOURS, "2026-12-14", WEEK, thursdayAt("15:00"), ZONE)).toEqual([]);
  });
});

describe("bookingDeadlines (spec 030 research D5)", () => {
  it("uses the booking time for both when the time is asked", () => {
    const at = new Date("2026-12-12T01:30:00Z"); // Friday 19:30 in Costa Rica
    expect(bookingDeadlines(HOURS, "2026-12-11", "19:30", ZONE)).toEqual({
      answerBy: at,
      overAt: at,
    });
  });

  it("puts a time past midnight on the next calendar day", () => {
    const at = new Date("2026-12-14T07:00:00Z"); // Monday 01:00, Sunday's opening
    expect(bookingDeadlines(HOURS, "2026-12-13", "01:00", ZONE)).toEqual({
      answerBy: at,
      overAt: at,
    });
  });

  it("uses the first opening and the last closing without a time", () => {
    expect(bookingDeadlines(HOURS, "2026-12-11", null, ZONE)).toEqual({
      answerBy: new Date("2026-12-11T17:00:00Z"),
      overAt: new Date("2026-12-12T04:00:00Z"),
    });
    expect(bookingDeadlines(HOURS, "2026-12-13", null, ZONE)).toEqual({
      answerBy: new Date("2026-12-14T02:00:00Z"),
      overAt: new Date("2026-12-14T08:00:00Z"),
    });
  });

  it("keeps the day's own time when a range past midnight repeats it", () => {
    // Valid hours (research R9): 00:00–03:00 and 21:00–01:00 don't overlap in time, but both give
    // the date 00:00–00:45. The date's own early times win, once each, and the deadline agrees.
    const twice: BusinessHours = {
      ...HOURS,
      fri: [
        { open: "00:00", close: "03:00" },
        { open: "21:00", close: "01:00" },
      ],
    };
    const times = bookingTimes(twice, "2026-12-11", WEEK, thursdayAt("12:00"), ZONE);
    expect(times.filter((time) => time === "00:30")).toEqual(["00:30"]);
    expect(new Set(times).size).toBe(times.length);
    expect(times.at(0)).toBe("00:00");
    expect(times.at(-1)).toBe("23:45");
    expect(bookingDeadlines(twice, "2026-12-11", "00:30", ZONE)?.answerBy).toEqual(
      new Date("2026-12-11T06:30:00Z"),
    );
  });

  it("refuses a closed day and a time that is not one of the day's steps", () => {
    expect(bookingDeadlines(HOURS, "2026-12-14", null, ZONE)).toBeNull();
    expect(bookingDeadlines(HOURS, "2026-12-11", "19:10", ZONE)).toBeNull();
    expect(bookingDeadlines(HOURS, "2026-12-11", "16:00", ZONE)).toBeNull();
  });
});
