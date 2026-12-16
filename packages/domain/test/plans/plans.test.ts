import { describe, expect, it } from "vitest";
import {
  aiUsageThreshold,
  isPaidPlan,
  isPlan,
  LIST_PRICE_CENTS,
  limitBasis,
  monthBounds,
  monthlyTotalCents,
  newPropertyPlan,
  newPropertyPlans,
  newPropertyRoom,
  planPrices,
  priceCents,
  replyCap,
} from "../../src/plans/index.js";

const mix = (free: number, pro: number, business: number) => ({ free, pro, business });

describe("plans per property (spec 034a FR-006, FR-012)", () => {
  it("knows the plans", () => {
    expect(isPlan("pro")).toBe(true);
    expect(isPlan("enterprise")).toBe(false);
    expect(isPaidPlan("business")).toBe(true);
    expect(isPaidPlan("free")).toBe(false);
    expect(LIST_PRICE_CENTS).toEqual({ free: 0, pro: 500, business: 1000 });
  });

  it("caps replies at 50 with a Free house, plus 100 per Pro and 200 per Business", () => {
    // The business model's example: 2 Pro, 1 Business and 1 Free give 450.
    expect(replyCap(mix(1, 2, 1), null, false)).toEqual({ limit: 450, source: "plan" });
    expect(replyCap(mix(2, 0, 0), null, false).limit).toBe(50);
    expect(replyCap(mix(0, 1, 0), null, false).limit).toBe(100);
    // No active house: a Free account, never at its cap.
    expect(replyCap(mix(0, 0, 0), null, false).limit).toBe(50);
    expect(replyCap(mix(1, 2, 1), 2000, false)).toEqual({ limit: 2000, source: "custom" });
  });

  it("caps at 50 while a month is unpaid after its last retry, over a custom cap (034b FR-020)", () => {
    const failed = { limit: 50, source: "payment_failed" };
    expect(replyCap(mix(0, 3, 1), null, true)).toEqual(failed);
    expect(replyCap(mix(0, 3, 1), 2000, true)).toEqual(failed);
  });

  it("prices houses at the list or the account's volume price", () => {
    const list = planPrices({ proCents: null, businessCents: null });
    expect(list).toEqual({ proCents: 500, businessCents: 1000, volume: false });
    expect(monthlyTotalCents(mix(1, 2, 1), list)).toBe(2000);
    const volume = planPrices({ proCents: 400, businessCents: null });
    expect(volume).toEqual({ proCents: 400, businessCents: 1000, volume: true });
    expect(priceCents("pro", volume)).toBe(400);
    expect(priceCents("free", volume)).toBe(0);
    expect(monthlyTotalCents(mix(0, 3, 0), planPrices({ proCents: 0, businessCents: 0 }))).toBe(0);
  });
});

describe("new houses (spec 034a FR-002, FR-003)", () => {
  it("is Free while there is room, then the extra plan, else none", () => {
    expect(newPropertyPlan(0, null)).toBe("free");
    expect(newPropertyPlan(1, null)).toBe("free");
    expect(newPropertyPlan(2, null)).toBeNull();
    expect(newPropertyPlan(2, "pro")).toBe("pro");
  });

  it("counts the room for new houses", () => {
    expect(newPropertyRoom(0, null)).toBe(2);
    expect(newPropertyRoom(2, null)).toBe(0);
    expect(newPropertyRoom(3, null)).toBe(0);
    expect(newPropertyRoom(2, "pro")).toBe(Number.POSITIVE_INFINITY);
  });

  it("plans an import in order, taking what fits", () => {
    expect(newPropertyPlans(1, null, 3)).toEqual(["free"]);
    expect(newPropertyPlans(0, "business", 4)).toEqual(["free", "free", "business", "business"]);
    expect(newPropertyPlans(2, null, 2)).toEqual([]);
  });
});

describe("derived limit basis (spec 011 FR-005)", () => {
  it("sizes a Free-only account for 2, any other by its houses plus 2", () => {
    expect(limitBasis(mix(0, 0, 0))).toBe(2);
    expect(limitBasis(mix(2, 0, 0))).toBe(2);
    expect(limitBasis(mix(1, 1, 0))).toBe(4);
    expect(limitBasis(mix(0, 10, 2))).toBe(14);
  });
});

describe("months and thresholds (FR-007, FR-009)", () => {
  it("bounds the Costa Rica calendar month, 1st 00:00 at UTC−6 (spec 035 FR-037)", () => {
    const december = {
      start: "2026-12-01T06:00:00.000Z",
      resetsAt: "2027-01-01T06:00:00.000Z",
      firstDay: "2026-12-01",
    };
    const iso = (bounds: ReturnType<typeof monthBounds>) => ({
      start: bounds.start.toISOString(),
      resetsAt: bounds.resetsAt.toISOString(),
      firstDay: bounds.firstDay,
    });
    // 31 Dec 23:30 in Costa Rica is already 1 Jan in UTC.
    expect(iso(monthBounds(new Date("2027-01-01T05:30:00.000Z")))).toEqual(december);
    // 1 Jan 03:00 UTC is 31 Dec 21:00 in Costa Rica.
    expect(iso(monthBounds(new Date("2027-01-01T03:00:00.000Z")))).toEqual(december);
    // 1 Jan 00:30 in Costa Rica.
    expect(iso(monthBounds(new Date("2027-01-01T06:30:00.000Z")))).toEqual({
      start: "2027-01-01T06:00:00.000Z",
      resetsAt: "2027-02-01T06:00:00.000Z",
      firstDay: "2027-01-01",
    });
    // The first moment of the month belongs to it.
    expect(monthBounds(new Date("2026-12-01T06:00:00.000Z")).firstDay).toBe("2026-12-01");
    expect(monthBounds(new Date("2026-12-01T05:59:59.999Z")).firstDay).toBe("2026-11-01");
  });

  it("reports 80% and 100%", () => {
    expect(aiUsageThreshold(79, 100)).toBeNull();
    expect(aiUsageThreshold(80, 100)).toBe(80);
    expect(aiUsageThreshold(99, 100)).toBe(80);
    expect(aiUsageThreshold(100, 100)).toBe(100);
    expect(aiUsageThreshold(250, 100)).toBe(100);
    expect(aiUsageThreshold(240, 300)).toBe(80);
  });
});
