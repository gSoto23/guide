import { describe, expect, it } from "vitest";
import {
  MIN_PAYOUT_CRC,
  payableDay,
  payoutDateOn,
  planHostShares,
  type HostShareInput,
} from "../../src/index.js";

/** Spec 031 US3 (T022; FR-020, FR-022, FR-032). Today is 10 December 2026 in Costa Rica. */
const TODAY = "2026-12-10";

function share(values: Partial<HostShareInput> & { purchaseId: string }): HostShareInput {
  return {
    shareCrc: 600,
    unpaidCrc: values.paidOn ? 0 : (values.shareCrc ?? 600),
    earnedOn: "2026-11-02",
    settled: true,
    frozenOn: null,
    paidOn: null,
    ...values,
  };
}

describe("payable day and payout date (FR-020, FR-022)", () => {
  it("counts 45 Costa Rica business days, skipping 1 and 25 December and 1 January", () => {
    expect(payableDay("2026-11-02")).toBe("2027-01-07");
    expect(payoutDateOn("2027-01-07")).toBe("2027-01-29");
  });

  it("pays on the month's last business day, or the next month's when it has passed", () => {
    expect(payoutDateOn("2026-12-10")).toBe("2026-12-31");
    expect(payoutDateOn("2026-11-30")).toBe("2026-11-30");
    // 31 January 2027 is a Sunday: that month pays on Friday the 29th.
    expect(payoutDateOn("2027-01-30")).toBe("2027-02-26");
  });
});

describe("share statuses (data-model «Derived values»)", () => {
  it("waits for the business while its statement is unpaid or not yet issued", () => {
    const plan = planHostShares([share({ purchaseId: "a", settled: false })], TODAY);
    expect(plan.shares).toEqual([
      { purchaseId: "a", status: "waiting", payoutOn: null, paidOn: null },
    ]);
    expect(plan.next).toBeNull();
  });

  it("schedules a settled share for the first payout after 45 business days", () => {
    const plan = planHostShares([share({ purchaseId: "a", shareCrc: 6_000 })], TODAY);
    expect(plan.shares[0]).toMatchObject({ status: "scheduled", payoutOn: "2027-01-29" });
    expect(plan.next).toEqual({ payoutOn: "2027-01-29", amountCrc: 6_000, rollsOver: false });
  });

  it("moves a share whose payout date has passed to the next payout", () => {
    // 1 September + 45 business days is 4 November: November's payout, already gone.
    const plan = planHostShares(
      [share({ purchaseId: "a", earnedOn: "2026-09-01", shareCrc: 7_000 })],
      TODAY,
    );
    expect(plan.shares[0]).toMatchObject({ status: "scheduled", payoutOn: "2026-12-31" });
  });

  it("passes a host total under ₡5,000 to the following payout, per payout date", () => {
    const small = planHostShares(
      [
        share({ purchaseId: "a", shareCrc: 2_500 }),
        share({ purchaseId: "b", shareCrc: 1_500 }),
        // A later payout is not part of the next one.
        share({ purchaseId: "c", earnedOn: "2026-12-07", shareCrc: 9_000 }),
      ],
      TODAY,
    );
    expect(small.shares.map((view) => view.status)).toEqual([
      "rolls_over",
      "rolls_over",
      "scheduled",
    ]);
    expect(small.next).toEqual({ payoutOn: "2027-01-29", amountCrc: 4_000, rollsOver: true });

    const enough = planHostShares(
      [
        share({ purchaseId: "a", shareCrc: 2_500 }),
        share({ purchaseId: "b", shareCrc: MIN_PAYOUT_CRC - 2_500 }),
      ],
      TODAY,
    );
    expect(enough.shares.map((view) => view.status)).toEqual(["scheduled", "scheduled"]);
    expect(enough.next?.rollsOver).toBe(false);
  });

  it("keeps frozen and paid shares as they are", () => {
    const plan = planHostShares(
      [
        share({ purchaseId: "a", frozenOn: "2026-12-31", shareCrc: 5_200 }),
        share({ purchaseId: "b", paidOn: "2026-11-30" }),
      ],
      TODAY,
    );
    expect(plan.shares).toEqual([
      { purchaseId: "a", status: "frozen", payoutOn: "2026-12-31", paidOn: null },
      { purchaseId: "b", status: "paid", payoutOn: null, paidOn: "2026-11-30" },
    ]);
    expect(plan.next).toEqual({ payoutOn: "2026-12-31", amountCrc: 5_200, rollsOver: false });
  });

  it("leaves a share undated when its payable day falls in a year with no holiday list", () => {
    const plan = planHostShares([share({ purchaseId: "a", earnedOn: "2027-11-20" })], "2027-11-25");
    expect(plan.shares[0]).toMatchObject({ status: "undated", payoutOn: null });
    expect(plan.next).toBeNull();
  });
});
