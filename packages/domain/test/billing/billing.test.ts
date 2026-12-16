import { describe, expect, it } from "vitest";
import {
  chargeAfterDecline,
  earliestBillingMonth,
  isOpenCharge,
  monthBill,
  orderNumber,
  type PlanChangeDay,
  type PriceChangeDay,
} from "../../src/index.js";

const HOUSE_A = "a0000000-0000-4000-8000-000000000001";
const HOUSE_B = "b0000000-0000-4000-8000-000000000002";

const change = (
  propertyId: string,
  day: string,
  plan: PlanChangeDay["plan"],
  activeAfter = true,
): PlanChangeDay => ({ propertyId, day, plan, activeAfter });

function bill(
  month: string,
  changes: PlanChangeDay[],
  options: { prices?: PriceChangeDay[]; notBilled?: { from: string; until: string | null }[] } = {},
) {
  return monthBill({
    month,
    changes,
    prices: options.prices ?? [],
    notBilled: options.notBilled ?? [],
  });
}

describe("the month's days and amounts (034b FR-011, FR-012)", () => {
  it("charges USD 5.00 + USD 3.23 for a full Pro month and 10 Business days of 31 (US3)", () => {
    const result = bill("2026-03", [
      change(HOUSE_A, "2026-01-10", "pro"),
      change(HOUSE_B, "2026-03-22", "business"),
    ]);
    expect(result.lines).toEqual([
      { propertyId: HOUSE_A, plan: "pro", priceCents: 500, days: 31, amountCents: 500 },
      { propertyId: HOUSE_B, plan: "business", priceCents: 1000, days: 10, amountCents: 323 },
    ]);
    expect(result.totalCents).toBe(823);
  });

  it("bills each day on the plan the house had at the end of that day", () => {
    const result = bill("2026-04", [
      change(HOUSE_A, "2026-02-01", "free"),
      change(HOUSE_A, "2026-04-11", "pro"),
      change(HOUSE_A, "2026-04-21", "free"),
    ]);
    expect(result.lines).toEqual([
      { propertyId: HOUSE_A, plan: "free", priceCents: 0, days: 20, amountCents: 0 },
      { propertyId: HOUSE_A, plan: "pro", priceCents: 500, days: 10, amountCents: 167 },
    ]);
  });

  it("counts a day the house was active for any part of it, and none after its removal", () => {
    const removed = bill("2026-04", [
      change(HOUSE_A, "2026-03-01", "pro"),
      change(HOUSE_A, "2026-04-03", "pro", false),
    ]);
    expect(removed.lines[0]).toMatchObject({ days: 3, amountCents: 50 });
    const sameDay = bill("2026-04", [change(HOUSE_A, "2026-04-03", "business", false)]);
    expect(sameDay.lines[0]).toMatchObject({ days: 1, amountCents: 33 });
  });

  it("counts a restored house again from the day it came back", () => {
    const result = bill("2026-04", [
      change(HOUSE_A, "2026-03-01", "pro"),
      change(HOUSE_A, "2026-04-05", "pro", false),
      change(HOUSE_A, "2026-04-26", "pro"),
    ]);
    expect(result.lines[0]).toMatchObject({ days: 10, amountCents: 167 });
  });

  it("bills nothing for a house removed before the month, or created after it", () => {
    const result = bill("2026-04", [
      change(HOUSE_A, "2026-03-01", "pro"),
      change(HOUSE_A, "2026-03-31", "pro", false),
      change(HOUSE_B, "2026-05-01", "pro"),
    ]);
    expect(result).toEqual({ lines: [], totalCents: 0 });
  });

  it("uses the account's price of each day, so a change in the month splits the line", () => {
    const result = bill("2026-04", [change(HOUSE_A, "2026-01-01", "pro")], {
      prices: [
        { effectiveOn: "2026-02-01", proCents: 400, businessCents: null },
        { effectiveOn: "2026-04-16", proCents: null, businessCents: null },
      ],
    });
    expect(result.lines).toEqual([
      { propertyId: HOUSE_A, plan: "pro", priceCents: 400, days: 15, amountCents: 200 },
      { propertyId: HOUSE_A, plan: "pro", priceCents: 500, days: 15, amountCents: 250 },
    ]);
  });

  it("rounds half up once per house, and the lines always add up to the house", () => {
    // 1 day at 500 and 1 day at 1000 of 30: 16.67 + 33.33 = 50 cents, not 17 + 33 + a stray cent.
    const split = bill("2026-04", [
      change(HOUSE_A, "2026-04-01", "pro"),
      change(HOUSE_A, "2026-04-02", "business", false),
    ]);
    expect(split.lines.map((line) => line.amountCents)).toEqual([17, 33]);
    expect(split.totalCents).toBe(50);
    // Exactly half a cent rounds up: 1 cent x 15 days of 30.
    const half = bill("2026-04", [change(HOUSE_A, "2026-04-16", "pro")], {
      prices: [{ effectiveOn: "2026-01-01", proCents: 1, businessCents: null }],
    });
    expect(half.totalCents).toBe(1);
    for (const price of [1, 7, 333, 999, 100_000]) {
      for (const day of ["2026-04-02", "2026-04-11", "2026-04-29"]) {
        const result = bill(
          "2026-04",
          [change(HOUSE_A, "2026-01-01", "pro"), change(HOUSE_A, day, "business")],
          { prices: [{ effectiveOn: "2026-01-01", proCents: price, businessCents: price + 3 }] },
        );
        const proDays = Number(day.slice(8)) - 1;
        const exact = (price * proDays + (price + 3) * (30 - proDays)) / 30;
        expect(result.totalCents).toBe(Math.floor(exact + 0.5));
        expect(result.lines.every((line) => line.amountCents >= 0)).toBe(true);
        expect(result.lines.reduce((sum, line) => sum + line.amountCents, 0)).toBe(
          result.totalCents,
        );
      }
    }
  });

  it("leaves out the days after the last failed retry, until the charge was settled (B3)", () => {
    const result = bill("2026-04", [change(HOUSE_A, "2026-01-01", "pro")], {
      notBilled: [{ from: "2026-04-08", until: "2026-04-20" }],
    });
    expect(result.lines[0]).toMatchObject({ days: 18, amountCents: 300 });
    const open = bill("2026-05", [change(HOUSE_A, "2026-01-01", "pro")], {
      notBilled: [{ from: "2026-04-08", until: null }],
    });
    expect(open).toEqual({ lines: [], totalCents: 0 });
  });

  it("handles February of a leap year", () => {
    const result = bill("2028-02", [change(HOUSE_A, "2028-02-29", "business")]);
    expect(result.lines[0]).toMatchObject({ days: 1, amountCents: 34 });
  });
});

describe("the charge's path after a decline (034b FR-019, FR-021)", () => {
  const first = "2026-04-01";

  it("retries 3 and 7 days after the first attempt, then fails", () => {
    expect(
      chargeAfterDecline({
        cause: "scheduled",
        automaticAttempts: 1,
        firstAttemptOn: first,
        today: first,
        before: { status: "scheduled", nextAttemptOn: first },
      }),
    ).toEqual({ status: "declined", nextAttemptOn: "2026-04-04" });
    expect(
      chargeAfterDecline({
        cause: "retry",
        automaticAttempts: 2,
        firstAttemptOn: first,
        today: "2026-04-04",
        before: { status: "declined", nextAttemptOn: "2026-04-04" },
      }),
    ).toEqual({ status: "declined", nextAttemptOn: "2026-04-08" });
    expect(
      chargeAfterDecline({
        cause: "retry",
        automaticAttempts: 3,
        firstAttemptOn: first,
        today: "2026-04-08",
        before: { status: "declined", nextAttemptOn: "2026-04-08" },
      }),
    ).toEqual({ status: "failed", nextAttemptOn: null });
  });

  it("never plans a retry for a day that already passed", () => {
    expect(
      chargeAfterDecline({
        cause: "retry",
        automaticAttempts: 2,
        firstAttemptOn: first,
        today: "2026-04-10",
        before: { status: "declined", nextAttemptOn: "2026-04-04" },
      }),
    ).toEqual({ status: "declined", nextAttemptOn: "2026-04-11" });
  });

  it("puts the charge back where it was when a new card or staff's try declines", () => {
    for (const cause of ["new_card", "staff"] as const) {
      expect(
        chargeAfterDecline({
          cause,
          automaticAttempts: 1,
          firstAttemptOn: first,
          today: "2026-04-02",
          before: { status: "declined", nextAttemptOn: "2026-04-04" },
        }),
      ).toEqual({ status: "declined", nextAttemptOn: "2026-04-04" });
      expect(
        chargeAfterDecline({
          cause,
          automaticAttempts: 3,
          firstAttemptOn: first,
          today: "2026-04-20",
          before: { status: "failed", nextAttemptOn: null },
        }),
      ).toEqual({ status: "failed", nextAttemptOn: null });
    }
  });

  it("knows the open states", () => {
    expect(["scheduled", "sent", "declined", "failed"].every((s) => isOpenCharge(s as never))).toBe(
      true,
    );
    expect(isOpenCharge("paid")).toBe(false);
    expect(isOpenCharge("waived")).toBe(false);
  });
});

describe("order numbers and the first month (034b FR-014, FR-018)", () => {
  it("names the month, the charge and the attempt", () => {
    expect(orderNumber("2026-03", "0198d3f2-1111-7abc-8def-0123456789ab", 2)).toBe(
      "GD-202603-0123456789AB-2",
    );
  });

  it("starts at the earliest on the first month whose 1st is 30 days away", () => {
    expect(earliestBillingMonth("2026-12-15")).toBe("2027-02");
    expect(earliestBillingMonth("2026-12-02")).toBe("2027-01");
    expect(earliestBillingMonth("2026-12-03")).toBe("2027-02");
    expect(earliestBillingMonth("2027-01-30")).toBe("2027-03");
  });
});
