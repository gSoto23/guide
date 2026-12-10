import { describe, expect, it } from "vitest";
import {
  BENEFITS_RADII_KM,
  boundingBox,
  closedAllWeek,
  distanceMeters,
  formatDistance,
  isOpenNow,
  nextBenefitsRadius,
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

describe("distance chips and the bounding box (FR-011a, FR-011b)", () => {
  it("offers 10, 25, 50 and 100 km, each pointing to the next", () => {
    expect(BENEFITS_RADII_KM).toEqual([10, 25, 50, 100]);
    expect(nextBenefitsRadius(10)).toBe(25);
    expect(nextBenefitsRadius(50)).toBe(100);
    expect(nextBenefitsRadius(100)).toBeNull();
  });

  it("draws a box that holds the whole circle", () => {
    const center = { latitude: 10.47089, longitude: -84.64535 };
    const box = boundingBox(center, 10);
    for (const bearing of [0, 45, 90, 135, 180, 225, 270, 315]) {
      const rad = (bearing * Math.PI) / 180;
      // A point 9.99 km away on that bearing (small-distance approximation).
      const point = {
        latitude: center.latitude + (9.99 / 111.195) * Math.cos(rad),
        longitude:
          center.longitude +
          (9.99 / (111.195 * Math.cos((center.latitude * Math.PI) / 180))) * Math.sin(rad),
      };
      expect(distanceMeters(center, point)).toBeLessThan(10_000);
      expect(point.latitude).toBeGreaterThanOrEqual(box.minLatitude);
      expect(point.latitude).toBeLessThanOrEqual(box.maxLatitude);
      expect(point.longitude).toBeGreaterThanOrEqual(box.minLongitude);
      expect(point.longitude).toBeLessThanOrEqual(box.maxLongitude);
    }
    expect(boundingBox({ latitude: 89.99, longitude: 0 }, 300).maxLongitude).toBe(180);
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
