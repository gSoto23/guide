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
  roomLeft,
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
    expect(replyCap(mix(1, 2, 1), null)).toEqual({ limit: 450, source: "plan" });
    expect(replyCap(mix(2, 0, 0), null).limit).toBe(50);
    expect(replyCap(mix(0, 1, 0), null).limit).toBe(100);
    expect(replyCap(mix(0, 0, 0), null).limit).toBe(0);
    expect(replyCap(mix(1, 2, 1), 2000)).toEqual({ limit: 2000, source: "custom" });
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

  it("counts room left, with no cap when unlimited", () => {
    expect(roomLeft(2, 1)).toBe(1);
    expect(roomLeft(2, 5)).toBe(0);
    expect(roomLeft(null, 99)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("months and thresholds (FR-007, FR-009)", () => {
  it("bounds the UTC calendar month", () => {
    const bounds = monthBounds(new Date("2026-12-31T23:59:59.000Z"));
    expect(bounds.start.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(bounds.resetsAt.toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(monthBounds(new Date("2027-01-01T00:00:00.000Z")).start.toISOString()).toBe(
      "2027-01-01T00:00:00.000Z",
    );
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
