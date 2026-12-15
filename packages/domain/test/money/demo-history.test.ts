import { describe, expect, it } from "vitest";
import { demoPurchaseDays, planHostShares, type HostShareInput } from "../../src/index.js";

/**
 * Spec 031b T008 (research R9): on any day a demo is made, the seeded purchase days give shares
 * that are paid, roll over, are scheduled and wait. The days cover month starts and ends, a
 * holiday and a year end within the holiday list (2026 and 2027).
 */
const DAYS = [
  "2026-09-01",
  "2026-10-15",
  "2026-11-30",
  "2026-12-14",
  "2026-12-31",
  "2027-01-01",
  "2027-01-04",
  "2027-03-31",
  "2027-06-30",
  "2027-07-01",
];

describe.each(DAYS)("the demo's purchase days on %s", (today) => {
  const days = demoPurchaseDays(today);

  it("has two days for each state, all on or before today", () => {
    for (const list of [
      days.paid,
      days.rollsOver,
      days.scheduled,
      days.sent,
      days.overdue,
      days.thisMonth,
    ]) {
      expect(list.length).toBeGreaterThan(0);
      expect(list.length).toBeLessThanOrEqual(2);
      for (const day of list) expect(day <= today).toBe(true);
    }
    expect(days.paidPayoutOn <= today).toBe(true);
  });

  it("gives each state as planHostShares computes it", () => {
    const shares: (HostShareInput & { want: string })[] = [];
    const add = (list: string[], want: string, values: Partial<HostShareInput>) => {
      for (const earnedOn of list) {
        shares.push({
          purchaseId: `${want}-${earnedOn}`,
          shareCrc: 1_000,
          unpaidCrc: 1_000,
          earnedOn,
          settled: true,
          frozenOn: null,
          paidOn: null,
          want,
          ...values,
        });
      }
    };
    add(days.paid, "paid", { unpaidCrc: 0, paidOn: days.paidPayoutOn });
    add(days.rollsOver, "rolls_over", {});
    add(days.scheduled, "scheduled", { shareCrc: 4_000, unpaidCrc: 4_000 });
    add(days.sent, "waiting", { settled: false });
    add(days.overdue, "waiting", { settled: false });
    add(days.thisMonth, "waiting", { settled: false });
    const plan = planHostShares(shares, today);
    for (const view of plan.shares) {
      const share = shares.find((s) => s.purchaseId === view.purchaseId)!;
      expect(view.status, share.purchaseId).toBe(share.want);
    }
    expect(plan.next?.rollsOver).toBe(true);
  });
});
