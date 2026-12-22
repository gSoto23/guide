import { describe, expect, it } from "vitest";
import {
  commissionCrc,
  guestPaysCrc,
  isPurchaseTotal,
  MAX_PURCHASE_TOTAL_CRC,
  purchaseCommissionCrc,
  purchasePoints,
} from "../../src/index.js";

describe("purchase money (spec 029 FR-016 to FR-018)", () => {
  it("rounds each share half up to the colón", () => {
    expect(commissionCrc(30_000, 300)).toBe(900);
    expect(commissionCrc(30_000, 200)).toBe(600);
    expect(commissionCrc(15, 1000)).toBe(2); // 1.5 → 2
    expect(commissionCrc(14, 1000)).toBe(1); // 1.4 → 1
    expect(commissionCrc(5, 1000)).toBe(1); // 0.5 → 1
    expect(commissionCrc(4, 1000)).toBe(0);
    expect(commissionCrc(MAX_PURCHASE_TOTAL_CRC, 10_000)).toBe(MAX_PURCHASE_TOTAL_CRC);
  });

  it("adds Guidesk's and the host's commission, each rounded on its own", () => {
    // 15 × 3% = 0.45 → 0 and 15 × 2% = 0.3 → 0, never round(0.75) = 1.
    expect(purchaseCommissionCrc(15, 300, 200)).toBe(0);
    expect(purchaseCommissionCrc(18_000, 300, 200)).toBe(540 + 360);
  });

  it("gives the guest 1 point per ₡1 000, rounded down (FR-019)", () => {
    expect(purchasePoints(999)).toBe(0);
    expect(purchasePoints(18_750)).toBe(18);
    expect(purchasePoints(70_000)).toBe(70);
  });

  it("says what the guest pays after the discount", () => {
    expect(guestPaysCrc(18_000, 1000)).toBe(16_200);
    expect(guestPaysCrc(15, 1000)).toBe(13);
    expect(guestPaysCrc(18_000, 0)).toBe(18_000);
  });

  it("refuses fractions, zero, negatives and totals above ₡5,000,000", () => {
    for (const total of [0, -1, 1.5, MAX_PURCHASE_TOTAL_CRC + 1, Number.NaN]) {
      expect(isPurchaseTotal(total)).toBe(false);
      expect(() => commissionCrc(total, 300)).toThrow(RangeError);
    }
    expect(isPurchaseTotal(1)).toBe(true);
    expect(isPurchaseTotal(MAX_PURCHASE_TOTAL_CRC)).toBe(true);
    expect(() => commissionCrc(100, -1)).toThrow(RangeError);
    expect(() => commissionCrc(100, 10_001)).toThrow(RangeError);
    expect(() => commissionCrc(100, 2.5)).toThrow(RangeError);
  });
});
