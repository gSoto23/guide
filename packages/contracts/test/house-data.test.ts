import { describe, expect, it } from "vitest";
import { houseDataPutSchema } from "../src/properties.js";

/**
 * Spec 026 (FR-017): the «Nota de check-in» limit counts characters as the database does
 * (`char_length`, code points), so a note the form's counter accepts is never refused for its
 * UTF-16 length. Fictional data only.
 */
const body = (checkInNote: string | null) => ({
  version: "2026-12-09T10:00:00.000Z",
  checkInTime: null,
  checkoutTime: null,
  wifi: { network: null },
  accessMethod: null,
  checkInNote,
  address: {
    country: null,
    districtCode: null,
    line1: null,
    unit: null,
    city: null,
    region: null,
    postalCode: null,
  },
  pin: { latitude: 9.88, longitude: -85.53 },
  healthCenter: null,
});

describe("check-in note limit", () => {
  it("accepts 200 emoji, which are 400 UTF-16 units", () => {
    const note = "🌴".repeat(200);
    expect(note.length).toBe(400);
    const parsed = houseDataPutSchema.safeParse(body(note));
    expect(parsed.success).toBe(true);
    expect(parsed.data?.checkInNote).toBe(note);
  });

  it("refuses 201 characters, emoji or not", () => {
    expect(houseDataPutSchema.safeParse(body("🌴".repeat(201))).success).toBe(false);
    const parsed = houseDataPutSchema.safeParse(body("x".repeat(201)));
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.path).toEqual(["checkInNote"]);
  });

  it("trims, and reads a blank note as none", () => {
    expect(houseDataPutSchema.parse(body(`  ${"á".repeat(200)}  `)).checkInNote).toBe(
      "á".repeat(200),
    );
    expect(houseDataPutSchema.parse(body("   ")).checkInNote).toBeNull();
    expect(houseDataPutSchema.parse(body(null)).checkInNote).toBeNull();
  });
});

describe("pin (spec 028 FR-008a)", () => {
  it("refuses a save without the house's pin", () => {
    expect(houseDataPutSchema.safeParse({ ...body(null), pin: null }).success).toBe(false);
    expect(houseDataPutSchema.safeParse(body(null)).success).toBe(true);
  });
});
