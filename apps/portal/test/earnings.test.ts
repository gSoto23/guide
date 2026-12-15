import { describe, expect, it } from "vitest";
import { earningsMonths, earningStatusClass } from "../lib/earnings";

/** H12 helpers (spec 031 US3): the month picker and the status pills by meaning (UI plan §5.3). */
describe("earnings helpers", () => {
  it("offers this month and the 11 before it, newest first", () => {
    const months = earningsMonths("2027-01-15");
    expect(months).toHaveLength(12);
    expect(months.slice(0, 3)).toEqual(["2027-01", "2026-12", "2026-11"]);
    expect(months.at(-1)).toBe("2026-02");
  });

  it("shows paid as success, passing to the next payout as neutral, the rest as waiting", () => {
    expect(earningStatusClass("paid")).toBe("badge badge-success");
    expect(earningStatusClass("rolls_over")).toBe("badge badge-neutral");
    for (const status of ["waiting", "scheduled", "frozen", "undated"] as const) {
      expect(earningStatusClass(status)).toBe("badge badge-waiting");
    }
  });
});
