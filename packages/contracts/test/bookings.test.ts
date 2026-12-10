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
