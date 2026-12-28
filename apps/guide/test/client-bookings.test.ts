import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOOKING_LEAD_MINUTES, bookingDays as domainDays } from "@guidesk/domain";
import {
  BOOKING_ERRORS,
  bookingBody,
  bookingChoices,
  bookingDayLabel,
  bookingErrorText,
  bookingTarget,
  readFormData,
  type BookingFormData,
} from "../src/client/bookings.js";

/**
 * Spec 030 T021: what the stay link's booking script decides. The sheet, the focus and the
 * property-link note are DOM work, covered end to end (bookings-guest e2e), as for Benefits.
 */
const TZ = "America/Costa_Rica";
const open = [{ open: "08:00", close: "18:00" }];
/** Open every day but Sunday, with the time and the party. */
const FORM: BookingFormData = {
  hours: { mon: open, tue: open, wed: open, thu: open, fri: open, sat: open, sun: [] },
  asksTime: true,
  asksParty: true,
  timeZone: TZ,
};
/** Thursday 10 December 2026, 15:00 in Costa Rica (UTC−6). */
const NOW = new Date("2026-12-10T21:00:00Z");
const text = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

// Today is 10 December 2026, so the dates read the same whatever year the tests run in (spec 045).
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-10T18:00:00Z"), toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the days and times the code allows (FR-005, research D4)", () => {
  it("offers only the code's days when the business is open", () => {
    const { days } = bookingChoices(
      FORM,
      { firstDay: "2026-12-08", lastDay: "2026-12-14" },
      null,
      NOW,
    );
    // Today still has times; Sunday the 13th is closed; nothing after the code's last day.
    expect(days).toEqual(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-14"]);
    expect(days).toEqual(
      domainDays(FORM.hours, { firstDay: "2026-12-08", lastDay: "2026-12-14" }, true, NOW, TZ),
    );
  });

  it("starts at the stay's first day, not today, when the stay is ahead", () => {
    const { days } = bookingChoices(
      FORM,
      { firstDay: "2026-12-12", lastDay: "2026-12-15" },
      null,
      NOW,
    );
    expect(days).toEqual(["2026-12-12", "2026-12-14", "2026-12-15"]);
  });

  it("offers today's times from the lead time on, in quarter hours", () => {
    const { times } = bookingChoices(
      FORM,
      { firstDay: "2026-12-08", lastDay: "2026-12-14" },
      "2026-12-10",
      NOW,
    );
    expect(BOOKING_LEAD_MINUTES).toBe(30);
    expect(times[0]).toBe("15:30");
    expect(times.every((time) => /^\d{2}:(00|15|30|45)$/.test(time))).toBe(true);
    expect(times.at(-1)! < "18:00").toBe(true);
  });

  it("falls back to the first day when the chosen one is gone, and asks no time when not asked", () => {
    const span = { firstDay: "2026-12-08", lastDay: "2026-12-14" };
    const gone = bookingChoices(FORM, span, "2026-12-13", NOW);
    expect(gone.times[0]).toBe("15:30");
    const dateOnly = bookingChoices({ ...FORM, asksTime: false }, span, "2026-12-11", NOW);
    expect(dateOnly.times).toEqual([]);
    expect(dateOnly.days).toContain("2026-12-11");
  });

  it("has no days once the code has ended", () => {
    expect(
      bookingChoices(FORM, { firstDay: "2026-12-01", lastDay: "2026-12-09" }, null, NOW),
    ).toEqual({
      days: [],
      times: [],
    });
  });
});

describe("the form's data and body", () => {
  it("reads the page's data attribute, refusing anything else", () => {
    expect(readFormData(JSON.stringify(FORM))).toEqual(FORM);
    for (const raw of [
      undefined,
      "",
      "not json",
      JSON.stringify({ ...FORM, hours: { mon: open } }),
      JSON.stringify({ ...FORM, asksTime: "yes" }),
      JSON.stringify({ ...FORM, timeZone: 5 }),
    ]) {
      expect(readFormData(raw), String(raw)).toBeNull();
    }
  });

  it("posts the filled fields only, with the party as a number", () => {
    const fields = new FormData();
    fields.set("publicId", "demoguidedemoguidedemoguid");
    fields.set("businessId", "00000000-0000-4000-8000-0000000000b1");
    fields.set("date", "2026-12-11");
    fields.set("time", "19:30");
    fields.set("party", "4");
    fields.set("note", "  ");
    expect(bookingBody(fields)).toEqual({
      publicId: "demoguidedemoguidedemoguid",
      businessId: "00000000-0000-4000-8000-0000000000b1",
      date: "2026-12-11",
      time: "19:30",
      party: 4,
    });
  });
});

describe("where the form goes after a saved booking (safeChannelUrl)", () => {
  it("opens only the API's wa.me link", () => {
    expect(bookingTarget("https://wa.me/50688887777?text=Hola")).toBe(
      "https://wa.me/50688887777?text=Hola",
    );
    for (const url of [
      "http://wa.me/50688887777",
      "https://wa.me.evil.example/x",
      "javascript:alert(1)",
      "https://api.whatsapp.com/send?phone=1",
      "/g/demoguidedemoguidedemoguid/es",
      null,
      undefined,
      42,
    ]) {
      expect(bookingTarget(url), String(url)).toBeNull();
    }
  });
});

describe("the refusals as text", () => {
  it("names each known code, and the generic text for anything else", () => {
    for (const code of BOOKING_ERRORS) {
      if (code === "date_outside_code") continue;
      expect(bookingErrorText(code, null, "es", text)).toBe(`benefits.booking.errors.${code}`);
    }
    for (const code of [undefined, null, "validation_failed", "internal", "__proto__"]) {
      expect(bookingErrorText(code, null, "es", text)).toBe("benefits.booking.errors.generic");
    }
  });

  it("names the code's last day for a date outside it", () => {
    expect(bookingErrorText("date_outside_code", "2026-12-14", "en", text)).toBe(
      'benefits.booking.errors.date_outside_code {"date":"Monday, December 14"}',
    );
    expect(bookingErrorText("date_outside_code", "soon", "en", text)).toBe(
      "benefits.booking.errors.generic",
    );
    expect(bookingDayLabel("2026-12-14", "es")).toBe("lunes, 14 de diciembre");
  });

  it("names the year of a day that isn't in this one (spec 045 FR-B01)", () => {
    expect(bookingDayLabel("2027-01-08", "es")).toBe("viernes, 8 de enero de 2027");
    expect(bookingDayLabel("2027-01-08", "en")).toBe("Friday, January 8, 2027");
    expect(bookingDayLabel("2027-01-08", "es", "2027")).toBe("viernes, 8 de enero");
    expect(bookingErrorText("date_outside_code", "2027-01-08", "es", text)).toBe(
      'benefits.booking.errors.date_outside_code {"date":"viernes, 8 de enero de 2027"}',
    );
  });
});
