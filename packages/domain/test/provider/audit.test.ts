import { describe, expect, it } from "vitest";
import {
  AT_BUSINESS_RADIUS_M,
  HEAVY_DAY_PURCHASES,
  HEAVY_SAME_BUSINESS_MINUTES,
  HEAVY_VALIDITY_PURCHASES,
  LATE_ARRIVAL_MINUTES,
  isLateArrival,
  locationVerdict,
} from "../../src/index.js";

describe("audit thresholds (spec 033 FR-010 to FR-012, FR-018, FR-019)", () => {
  it("keeps the plan's numbers", () => {
    expect(HEAVY_DAY_PURCHASES).toBe(6);
    expect(HEAVY_VALIDITY_PURCHASES).toBe(16);
    expect(HEAVY_SAME_BUSINESS_MINUTES).toBe(10);
    expect(AT_BUSINESS_RADIUS_M).toBe(150);
    expect(LATE_ARRIVAL_MINUTES).toBe(120);
  });
});

describe("locationVerdict (spec 033 FR-018, research R5)", () => {
  const located = { businessPinned: true, purged: false };

  it("reads at the business within 150 m after the phone's accuracy", () => {
    expect(locationVerdict({ ...located, distanceM: 40, accuracyM: 10 })).toEqual({
      kind: "at_business",
    });
    expect(locationVerdict({ ...located, distanceM: 210, accuracyM: 60 })).toEqual({
      kind: "at_business",
    });
  });

  it("reads away beyond 150 m, rounded to 10 m", () => {
    expect(locationVerdict({ ...located, distanceM: 900, accuracyM: 30 })).toEqual({
      kind: "away",
      meters: 870,
    });
    expect(locationVerdict({ ...located, distanceM: 151, accuracyM: 0 })).toEqual({
      kind: "away",
      meters: 150,
    });
    expect(locationVerdict({ ...located, distanceM: 155.4, accuracyM: 0 })).toEqual({
      kind: "away",
      meters: 160,
    });
  });

  it("says when the location was purged or the business has no pin", () => {
    expect(
      locationVerdict({ businessPinned: true, purged: true, distanceM: null, accuracyM: null }),
    ).toEqual({ kind: "purged" });
    expect(
      locationVerdict({ businessPinned: false, purged: false, distanceM: null, accuracyM: 12 }),
    ).toEqual({ kind: "no_business_pin" });
  });
});

describe("isLateArrival (spec 033 FR-019, Q11)", () => {
  const made = new Date("2026-12-12T18:40:00Z");

  it("flags an arrival more than 2 hours after the purchase", () => {
    expect(isLateArrival(made, new Date("2026-12-12T20:40:01Z"))).toBe(true);
    expect(isLateArrival(made, new Date("2026-12-12T21:15:00Z"))).toBe(true);
  });

  it("does not flag 2 hours or less", () => {
    expect(isLateArrival(made, new Date("2026-12-12T20:40:00Z"))).toBe(false);
    expect(isLateArrival(made, new Date("2026-12-12T18:41:00Z"))).toBe(false);
  });
});
