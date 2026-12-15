import { describe, expect, it } from "vitest";
import { isUnpaid, statementDisplayClass } from "../lib/admin/collections";
import { closedMonths, costaRicaToday } from "../lib/money";

/** A5 helpers (spec 031 US2): the month picker, Costa Rica's today and pills by meaning (C3). */
describe("collections helpers", () => {
  it("lists the closed months, newest first, across a year change", () => {
    expect(closedMonths("2027-02-03", 3)).toEqual(["2027-01", "2026-12", "2026-11"]);
  });

  it("reads today in Costa Rica, not in UTC", () => {
    // 05:30 UTC on 1 December is still 30 November in Costa Rica.
    expect(costaRicaToday(new Date("2026-12-01T05:30:00Z"))).toBe("2026-11-30");
  });

  it("marks what is due, overdue, settled or neutral (UI plan §5.3)", () => {
    expect(statementDisplayClass("due")).toBe("badge badge-waiting");
    expect(statementDisplayClass("overdue")).toBe("badge badge-danger");
    expect(statementDisplayClass("call")).toBe("badge badge-danger");
    expect(statementDisplayClass("guidesk_paid")).toBe("badge badge-success");
    expect(statementDisplayClass("guidesk_pays")).toBe("badge badge-neutral");
    expect(isUnpaid("guidesk_pays")).toBe(true);
    expect(isUnpaid("settled_zero")).toBe(false);
  });
});
