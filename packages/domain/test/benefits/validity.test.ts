import { describe, expect, it } from "vitest";
import {
  benefitCodeValidity,
  CODE_DAYS_AFTER_CHECKOUT,
  codeEndsAt,
  codeLastDay,
} from "../../src/index.js";

/** Spec 028 FR-003 and FR-004 as amended 2026-12-27 (research R3). */
const TZ = "America/Costa_Rica"; // UTC−6, no daylight saving
const at = (iso: string) => new Date(iso);
const base = { checkoutDate: "2026-12-14", revokedAt: null, timeZone: TZ };

describe("benefitCodeValidity", () => {
  it("runs to the end of the day 30 days after checkout in the property's zone", () => {
    const validity = benefitCodeValidity(base, at("2026-12-12T12:00:00Z"));
    expect(validity.endsAt.toISOString()).toBe("2027-01-14T06:00:00.000Z");
    expect(validity.lastDay).toBe("2027-01-13");
    expect(validity.state).toBe("active");
  });

  it("is active from the moment the code exists, long before check-in", () => {
    expect(benefitCodeValidity(base, at("2026-09-01T00:00:00Z")).state).toBe("active");
  });

  it("is active through the 30th day after checkout and expired the day after", () => {
    expect(benefitCodeValidity(base, at("2026-12-15T06:00:00Z")).state).toBe("active");
    expect(benefitCodeValidity(base, at("2027-01-14T05:59:59Z")).state).toBe("active");
    expect(benefitCodeValidity(base, at("2027-01-14T06:00:00Z")).state).toBe("expired");
  });

  it("follows a checkout that moves", () => {
    const moved = { ...base, checkoutDate: "2026-12-20" };
    expect(benefitCodeValidity(moved, at("2026-12-12T00:00:00Z")).lastDay).toBe("2027-01-19");
  });

  it("ends at midnight in the property's zone across daylight saving", () => {
    // New York leaves daylight saving on 2026-11-01: 30 days after 2026-10-05 is 2026-11-04.
    expect(codeEndsAt("2026-10-05", "America/New_York").toISOString()).toBe(
      "2026-11-05T05:00:00.000Z",
    );
  });

  it("is never valid once revoked", () => {
    const revoked = { ...base, revokedAt: at("2026-12-11T00:00:00Z") };
    expect(benefitCodeValidity(revoked, at("2026-12-12T12:00:00Z")).state).toBe("revoked");
    expect(benefitCodeValidity(revoked, at("2026-11-01T12:00:00Z")).state).toBe("revoked");
  });
});

describe("codeLastDay", () => {
  it("is checkout plus 30 days, across months and years", () => {
    expect(CODE_DAYS_AFTER_CHECKOUT).toBe(30);
    expect(codeLastDay("2026-12-14")).toBe("2027-01-13");
    expect(codeLastDay("2028-02-10")).toBe("2028-03-11");
  });
});
