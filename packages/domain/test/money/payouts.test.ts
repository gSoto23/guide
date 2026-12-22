import { describe, expect, it } from "vitest";
import {
  MIN_PAYOUT_CRC,
  payableDay,
  payoutDateOn,
  payoutReference,
  planHostPayout,
  planHostShares,
  type HostShareInput,
  type OpenShareInput,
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

describe("planHostPayout (A6; FR-031, FR-032)", () => {
  /** December 2026's payout: its last business day. */
  const PAYOUT_ON = payoutDateOn(TODAY);

  function open(values: Partial<OpenShareInput> & { purchaseId: string }): OpenShareInput {
    return {
      earningIds: [`e-${values.purchaseId}`],
      openCrc: 3_000,
      earnedOn: "2026-09-01",
      settled: true,
      businessName: "Soda Prueba",
      ...values,
    };
  }

  it("is ready at ₡5,000 or more with details, and takes every entry of the payable purchases", () => {
    const line = planHostPayout(
      [
        open({ purchaseId: "a", earningIds: ["e1", "e2", "e3"], openCrc: 6_400 }),
        open({ purchaseId: "b" }),
        open({ purchaseId: "late", earnedOn: "2026-11-02" }),
      ],
      true,
      PAYOUT_ON,
    );
    expect(line).toEqual({
      status: "ready",
      amountCrc: 9_400,
      waitingCrc: 0,
      purchases: 2,
      waitingPurchases: 0,
      waitingFor: null,
      waitingBusinesses: [],
      earningIds: ["e1", "e2", "e3", "e-b"],
    });
  });

  it("needs details, waits for a business, or passes to the next month", () => {
    expect(
      planHostPayout([open({ purchaseId: "a", openCrc: 6_000 })], false, PAYOUT_ON)?.status,
    ).toBe("missing_details");
    const waiting = planHostPayout(
      [
        open({ purchaseId: "a" }),
        open({ purchaseId: "b", settled: false, businessName: "Café Atrasado" }),
      ],
      true,
      PAYOUT_ON,
    );
    expect(waiting).toMatchObject({
      status: "waiting",
      amountCrc: 3_000,
      purchases: 1,
      waitingCrc: 3_000,
      waitingPurchases: 1,
      waitingFor: "Café Atrasado",
      waitingBusinesses: ["Café Atrasado"],
    });
    // Spec 039 drawing 07: every business still to pay, once each, oldest share first.
    expect(
      planHostPayout(
        [
          open({ purchaseId: "a" }),
          open({ purchaseId: "b", settled: false, businessName: "Soda Atrasada" }),
          open({
            purchaseId: "c",
            settled: false,
            businessName: "Café Atrasado",
            earnedOn: "2026-08-31",
          }),
          open({ purchaseId: "d", settled: false, businessName: "Soda Atrasada" }),
        ],
        true,
        PAYOUT_ON,
      )?.waitingBusinesses,
    ).toEqual(["Café Atrasado", "Soda Atrasada"]);
    expect(planHostPayout([open({ purchaseId: "a" })], true, PAYOUT_ON)).toMatchObject({
      status: "rolls_over",
      amountCrc: 3_000,
    });
    // A cancellation's negative entry lowers the total.
    expect(
      planHostPayout(
        [open({ purchaseId: "a", openCrc: 6_000 }), open({ purchaseId: "b", openCrc: -1_500 })],
        true,
        PAYOUT_ON,
      ),
    ).toMatchObject({ status: "rolls_over", amountCrc: 4_500 });
  });

  it("leaves out hosts with nothing due, and shares in a year without holidays", () => {
    expect(
      planHostPayout([open({ purchaseId: "a", earnedOn: "2026-11-02" })], true, PAYOUT_ON),
    ).toBeNull();
    expect(
      planHostPayout([open({ purchaseId: "a", earnedOn: "2031-01-10" })], true, "2031-03-31"),
    ).toBeNull();
  });

  it("freezes only shares already payable, even after the month's last business day (FR-020)", () => {
    // Saturday 31 October 2026 comes after Friday the 30th, October's payout date, so the export
    // plans November's payout. A share that becomes payable in November waits for it.
    const exportDay = "2026-10-31";
    const payoutOn = payoutDateOn(exportDay);
    expect(payoutOn).toBe("2026-11-30");
    const shares = [
      open({ purchaseId: "ready", earnedOn: "2026-07-20", openCrc: 6_000 }),
      open({ purchaseId: "november", earnedOn: "2026-09-01", openCrc: 6_000 }),
    ];
    expect(payableDay("2026-07-20") <= exportDay).toBe(true);
    expect(payableDay("2026-09-01") > exportDay).toBe(true);
    expect(payoutDateOn(payableDay("2026-09-01"))).toBe(payoutOn);
    // A6 shows both for the 30 November payout; the batch frozen on the 31st takes one.
    expect(planHostPayout(shares, true, payoutOn)?.earningIds).toEqual(["e-ready", "e-november"]);
    expect(planHostPayout(shares, true, payoutOn, exportDay)).toMatchObject({
      status: "ready",
      amountCrc: 6_000,
      earningIds: ["e-ready"],
    });
  });

  it("names the bank transfer with the payout date and the payout's id", () => {
    expect(payoutReference("2027-01-29", "3f2a9c1e-0000-4000-8000-000000000000")).toBe(
      "GUIDESK-2027-01-29-3F2A9C1E",
    );
  });
});
