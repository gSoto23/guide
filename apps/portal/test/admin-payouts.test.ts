import { describe, expect, it } from "vitest";
import { payoutStatusClass } from "../lib/admin/payouts";
import { formatShortDate } from "../lib/provider/format";

/** A6 helpers (spec 031 US5): host statuses as pills by meaning (C3). */
describe("payouts helpers", () => {
  it("marks ready as good news, waiting and missing details as warnings, a roll-over as neutral", () => {
    expect(payoutStatusClass("ready")).toBe("badge badge-success");
    expect(payoutStatusClass("waiting")).toBe("badge badge-waiting");
    expect(payoutStatusClass("missing_details")).toBe("badge badge-waiting");
    expect(payoutStatusClass("rolls_over")).toBe("badge badge-neutral");
  });
});

/** Spec 039 drawing 07: «Pagos anteriores» names each payout's day with its year. */
describe("an earlier payout's day", () => {
  it("reads «30 nov 2026» in Spanish and «Nov 30, 2026» in English", () => {
    expect(formatShortDate("es", "2026-11-30")).toBe("30 nov 2026");
    expect(formatShortDate("en", "2026-11-30")).toBe("Nov 30, 2026");
  });
});
