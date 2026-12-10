import { describe, expect, it } from "vitest";
import { guestBookingSchema, providerBookingProposeSchema } from "../src/bookings.js";

const BODY = {
  publicId: "abcdefghijklmnopqrstuvwxyz",
  businessId: "0f8fad5b-d9cb-469f-a165-70867728950e",
  date: "2026-12-12",
};

describe("guestBookingSchema (spec 030 contracts)", () => {
  it("takes the page without script's strings and trims the note", () => {
    expect(
      guestBookingSchema.parse({ ...BODY, time: "19:30", party: "4", note: "  Afuera " }),
    ).toEqual({ ...BODY, time: "19:30", party: 4, note: "Afuera" });
  });

  it("keeps the party between 1 and 20 and the note up to 300 characters", () => {
    expect(guestBookingSchema.safeParse({ ...BODY, party: 0 }).success).toBe(false);
    expect(guestBookingSchema.safeParse({ ...BODY, party: "21" }).success).toBe(false);
    expect(guestBookingSchema.safeParse({ ...BODY, party: 2.5 }).success).toBe(false);
    expect(guestBookingSchema.safeParse({ ...BODY, note: "   " }).success).toBe(false);
    expect(guestBookingSchema.safeParse({ ...BODY, note: "x".repeat(301) }).success).toBe(false);
    expect(guestBookingSchema.safeParse({ ...BODY, note: "x".repeat(300) }).success).toBe(true);
  });

  it("refuses control and bidi characters in the note, and keeps its line breaks (V-05)", () => {
    for (const note of ["a\u0000b", "a\u0007b", "a\tb", "a\u007fb", "a\u0085b"]) {
      expect(guestBookingSchema.safeParse({ ...BODY, note }).success, JSON.stringify(note)).toBe(
        false,
      );
    }
    for (const mark of ["\u202a", "\u202b", "\u202c", "\u202d", "\u202e", "\u2066", "\u2069"]) {
      const result = guestBookingSchema.safeParse({ ...BODY, note: `Mesa ${mark}afuera` });
      expect(result.success, JSON.stringify(mark)).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(["note"]);
    }
    expect(guestBookingSchema.parse({ ...BODY, note: "Mesa\r\nafuera\rcerca\n" }).note).toBe(
      "Mesa\nafuera\ncerca",
    );
    expect(guestBookingSchema.parse({ ...BODY, note: "Cumpleaños 🎂 de Ana" }).note).toBe(
      "Cumpleaños 🎂 de Ana",
    );
  });

  it("refuses a bad date or time, and any field it doesn't know, such as a name", () => {
    expect(guestBookingSchema.safeParse({ ...BODY, date: "12/12/2026" }).success).toBe(false);
    expect(guestBookingSchema.safeParse({ ...BODY, time: "24:00" }).success).toBe(false);
    expect(guestBookingSchema.safeParse({ ...BODY, guestName: "Ana" }).success).toBe(false);
    expect(guestBookingSchema.safeParse({ ...BODY, phone: "88887777" }).success).toBe(false);
  });
});

describe("providerBookingProposeSchema", () => {
  it("takes a date with an optional time", () => {
    expect(providerBookingProposeSchema.parse({ date: "2026-12-12" })).toEqual({
      date: "2026-12-12",
    });
    expect(
      providerBookingProposeSchema.safeParse({ date: "2026-12-12", time: "7pm" }).success,
    ).toBe(false);
  });
});
