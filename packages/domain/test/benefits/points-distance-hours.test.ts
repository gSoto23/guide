import { describe, expect, it } from "vitest";
import {
  closedAllWeek,
  distanceMeters,
  formatDistance,
  isOpenNow,
  pointsForPurchase,
  POINTS_PER_COLONES,
  type BusinessHours,
} from "../../src/index.js";

describe("pointsForPurchase (plan §6, FR-022)", () => {
  it("gives 1 point per ₡1,000, rounded down", () => {
    expect(POINTS_PER_COLONES).toBe(1000);
    expect(pointsForPurchase(0)).toBe(0);
    expect(pointsForPurchase(999)).toBe(0);
    expect(pointsForPurchase(1000)).toBe(1);
    expect(pointsForPurchase(12_500)).toBe(12);
  });

  it("refuses negative and fractional totals", () => {
    expect(() => pointsForPurchase(-1)).toThrow(RangeError);
    expect(() => pointsForPurchase(1000.5)).toThrow(RangeError);
  });
});

describe("distance (FR-013)", () => {
  it("measures the straight line between two pins", () => {
    // Two pins near La Fortuna, about 13.4 km apart along a parallel.
    const meters = distanceMeters(
      { latitude: 10.4678, longitude: -84.6427 },
      { latitude: 10.4632, longitude: -84.7646 },
    );
    expect(meters).toBeGreaterThan(13_300);
    expect(meters).toBeLessThan(13_500);
    expect(distanceMeters({ latitude: 10, longitude: -84 }, { latitude: 10, longitude: -84 })).toBe(
      0,
    );
  });

  it("shows metres under 1 km and kilometres with one decimal above", () => {
    expect(formatDistance(783, "es")).toBe("780 m");
    expect(formatDistance(800, "en")).toBe("800 m");
    expect(formatDistance(996, "es")).toBe("1,0 km");
    expect(formatDistance(2430, "es")).toBe("2,4 km");
    expect(formatDistance(2430, "en")).toBe("2.4 km");
  });
});

describe("isOpenNow (FR-014)", () => {
  const TZ = "America/Costa_Rica";
  const hours: BusinessHours = {
    ...closedAllWeek(),
    mon: [
      { open: "08:00", close: "12:00" },
      { open: "14:00", close: "18:00" },
    ],
    fri: [{ open: "18:00", close: "02:00" }],
  };

  it("checks today's ranges in the property's time zone", () => {
    // Monday 2026-12-14
    expect(isOpenNow(hours, TZ, new Date("2026-12-14T14:30:00Z"))).toBe(true); // 08:30
    expect(isOpenNow(hours, TZ, new Date("2026-12-14T19:00:00Z"))).toBe(false); // 13:00
    expect(isOpenNow(hours, TZ, new Date("2026-12-15T00:00:00Z"))).toBe(false); // 18:00, closes at 18:00
  });

  it("counts a range that closes after midnight on the next day", () => {
    // Friday 2026-12-18 23:00 and Saturday 01:30 local
    expect(isOpenNow(hours, TZ, new Date("2026-12-19T05:00:00Z"))).toBe(true);
    expect(isOpenNow(hours, TZ, new Date("2026-12-19T07:30:00Z"))).toBe(true);
    expect(isOpenNow(hours, TZ, new Date("2026-12-19T08:00:00Z"))).toBe(false);
  });

  it("says nothing when no hours are set", () => {
    expect(isOpenNow(closedAllWeek(), TZ, new Date())).toBeNull();
    expect(isOpenNow(null, TZ, new Date())).toBeNull();
  });
});
