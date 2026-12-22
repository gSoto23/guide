import { describe, expect, it } from "vitest";
import {
  type BillablePurchase,
  nextMonthOf,
  previousMonthOf,
  simulatedInvoiceReference,
  statementDueOn,
  statementLines,
  statementStatusOn,
} from "../../src/index.js";

function purchase(overrides: Partial<BillablePurchase>): BillablePurchase {
  return {
    purchaseId: "p1",
    madeMonth: "2026-11",
    totalCrc: 30_000,
    commissionCrc: 1_500,
    live: true,
    billedCrc: 0,
    hasLine: false,
    ...overrides,
  };
}

describe("statement lines (spec 031 FR-002, research D1)", () => {
  it("bills the month's purchases and adds up their commissions", () => {
    const draft = statementLines(
      "2026-11",
      [
        purchase({ purchaseId: "a", commissionCrc: 1_500 }),
        purchase({ purchaseId: "b", commissionCrc: 750, totalCrc: 15_000 }),
        purchase({ purchaseId: "c", commissionCrc: 2_500, totalCrc: 50_000 }),
      ],
      [],
    );
    expect(draft.lines.map((line) => line.kind)).toEqual(["purchase", "purchase", "purchase"]);
    expect(draft).toMatchObject({
      purchasesCount: 3,
      salesCrc: 95_000,
      commissionCrc: 4_750,
      creditsCrc: 0,
      totalCrc: 4_750,
    });
  });

  it("nets a shop's credits, down to a negative total", () => {
    const draft = statementLines(
      "2026-11",
      [purchase({ commissionCrc: 2_000 })],
      [{ redemptionId: "r1", costCrc: 5_000 }],
    );
    expect(draft).toMatchObject({ commissionCrc: 2_000, creditsCrc: 5_000, totalCrc: -3_000 });
    expect(draft.lines[1]).toEqual({ kind: "credit", redemptionId: "r1", amountCrc: 5_000 });
  });

  it("bills a late purchase from a closed month as an adjustment naming its month", () => {
    const draft = statementLines("2026-12", [purchase({ madeMonth: "2026-11" })], []);
    expect(draft.lines).toEqual([
      {
        kind: "adjustment",
        purchaseId: "p1",
        amountCrc: 1_500,
        note: "late",
        madeMonth: "2026-11",
      },
    ]);
    expect(draft.purchasesCount).toBe(1);
  });

  it("bills the difference of a purchase corrected or cancelled after its statement", () => {
    const corrected = statementLines(
      "2026-12",
      [purchase({ commissionCrc: 1_000, billedCrc: 1_500, hasLine: true })],
      [],
    );
    expect(corrected.lines).toEqual([
      {
        kind: "adjustment",
        purchaseId: "p1",
        amountCrc: -500,
        note: "correction",
        madeMonth: "2026-11",
      },
    ]);
    expect(corrected.purchasesCount).toBe(0);
    const cancelled = statementLines(
      "2026-12",
      [purchase({ commissionCrc: 0, live: false, billedCrc: 1_500, hasLine: true })],
      [],
    );
    expect(cancelled.totalCrc).toBe(-1_500);
  });

  it("adds nothing for a purchase already billed in full or cancelled before billing", () => {
    expect(
      statementLines("2026-12", [purchase({ billedCrc: 1_500, hasLine: true })], []).lines,
    ).toEqual([]);
    expect(
      statementLines("2026-11", [purchase({ commissionCrc: 0, live: false })], []).lines,
    ).toEqual([]);
  });

  it("keeps a live purchase with no commission on the statement", () => {
    const draft = statementLines("2026-11", [purchase({ commissionCrc: 0 })], []);
    expect(draft.lines).toEqual([{ kind: "purchase", purchaseId: "p1", amountCrc: 0 }]);
    expect(draft.totalCrc).toBe(0);
  });

  it("leaves a purchase of a later month for its own statement", () => {
    expect(statementLines("2026-11", [purchase({ madeMonth: "2026-12" })], []).lines).toEqual([]);
  });

  it("gives back a reversed redemption's credit as a reversal line (spec 033b FR-009)", () => {
    const draft = statementLines(
      "2026-12",
      [purchase({ purchaseId: "a", madeMonth: "2026-12", commissionCrc: 1_500 })],
      [{ redemptionId: "r2", costCrc: 4_000 }],
      [{ redemptionId: "r1", costCrc: 2_500, madeMonth: "2026-11" }],
    );
    expect(draft.lines).toEqual([
      { kind: "purchase", purchaseId: "a", amountCrc: 1_500 },
      { kind: "credit", redemptionId: "r2", amountCrc: 4_000 },
      { kind: "reversal", redemptionId: "r1", amountCrc: 2_500, madeMonth: "2026-11" },
    ]);
    expect(draft).toMatchObject({
      purchasesCount: 1,
      commissionCrc: 4_000,
      creditsCrc: 4_000,
      totalCrc: 0,
    });
  });

  it("makes a statement of a reversal alone", () => {
    const draft = statementLines(
      "2026-12",
      [],
      [],
      [{ redemptionId: "r1", costCrc: 2_500, madeMonth: "2026-10" }],
    );
    expect(draft.lines).toHaveLength(1);
    expect(draft).toMatchObject({ purchasesCount: 0, salesCrc: 0, totalCrc: 2_500 });
  });

  it("names the due date, the months around and the simulated reference", () => {
    expect(statementDueOn("2026-11")).toBe("2026-12-10");
    expect(statementDueOn("2026-12")).toBe("2027-01-10");
    expect(nextMonthOf("2026-12")).toBe("2027-01");
    expect(previousMonthOf("2027-01")).toBe("2026-12");
    expect(simulatedInvoiceReference("2026-11", 42)).toBe("SIM-202611-000042");
  });
});

describe("a statement's status as the screens read it (spec 039 review)", () => {
  const sent = { status: "sent" as const, totalCrc: 9_000, dueOn: "2026-12-10" };

  it("is overdue from the day after its due day in Costa Rica, before the hourly tick marks it", () => {
    expect(statementStatusOn(sent, "2026-12-10")).toBe("sent");
    expect(statementStatusOn(sent, "2026-12-11")).toBe("overdue");
    expect(statementStatusOn(sent, "2026-12-21")).toBe("overdue");
  });

  it("never makes a paid statement, or one Guidesk pays or that is zero, overdue", () => {
    expect(statementStatusOn({ ...sent, status: "paid" }, "2026-12-21")).toBe("paid");
    expect(statementStatusOn({ ...sent, totalCrc: -2_180 }, "2026-12-21")).toBe("sent");
    expect(statementStatusOn({ ...sent, totalCrc: 0 }, "2026-12-21")).toBe("sent");
    expect(statementStatusOn({ ...sent, status: "overdue" }, "2026-12-21")).toBe("overdue");
  });
});
