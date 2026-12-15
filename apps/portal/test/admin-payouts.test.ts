import { describe, expect, it } from "vitest";
import { payoutStatusClass } from "../lib/admin/payouts";

/** A6 helpers (spec 031 US5): host statuses as pills by meaning (C3). */
describe("payouts helpers", () => {
  it("marks ready as good news, waiting and missing details as warnings, a roll-over as neutral", () => {
    expect(payoutStatusClass("ready")).toBe("badge badge-success");
    expect(payoutStatusClass("waiting")).toBe("badge badge-waiting");
    expect(payoutStatusClass("missing_details")).toBe("badge badge-waiting");
    expect(payoutStatusClass("rolls_over")).toBe("badge badge-neutral");
  });
});
