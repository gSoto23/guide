import { describe, expect, it } from "vitest";
import { benefitCodeValidity, CODE_EXTENSION_DAYS, maxExtensionDate } from "../../src/index.js";

/** Spec 028 FR-003, FR-004 and the extension edge cases (research R3). */
const TZ = "America/Costa_Rica"; // UTC−6, no daylight saving
const at = (iso: string) => new Date(iso);
const base = {
  checkInDate: "2026-12-10",
  checkoutDate: "2026-12-14",
  extendedUntil: null,
  revokedAt: null,
  timeZone: TZ,
};

describe("benefitCodeValidity", () => {
  it("runs from 00:00 on check-in day to the end of checkout day in the property's zone", () => {
    const validity = benefitCodeValidity(base, at("2026-12-12T12:00:00Z"));
    expect(validity.validFrom.toISOString()).toBe("2026-12-10T06:00:00.000Z");
    expect(validity.endsAt.toISOString()).toBe("2026-12-15T06:00:00.000Z");
    expect(validity.lastDay).toBe("2026-12-14");
    expect(validity.state).toBe("active");
  });

  it("is upcoming before check-in day and expired after checkout day", () => {
    expect(benefitCodeValidity(base, at("2026-12-10T05:59:59Z")).state).toBe("upcoming");
    expect(benefitCodeValidity(base, at("2026-12-10T06:00:00Z")).state).toBe("active");
    expect(benefitCodeValidity(base, at("2026-12-15T05:59:59Z")).state).toBe("active");
    expect(benefitCodeValidity(base, at("2026-12-15T06:00:00Z")).state).toBe("expired");
  });

  it("counts an extension up to 30 days after checkout and clamps anything later", () => {
    expect(
      benefitCodeValidity({ ...base, extendedUntil: "2027-01-13" }, at("2027-01-13T12:00:00Z"))
        .lastDay,
    ).toBe("2027-01-13");
    expect(
      benefitCodeValidity({ ...base, extendedUntil: "2027-02-01" }, at("2027-01-01T00:00:00Z"))
        .lastDay,
    ).toBe("2027-01-13");
  });

  it("ignores an extension that is not after checkout", () => {
    expect(
      benefitCodeValidity({ ...base, extendedUntil: "2026-12-12" }, at("2026-12-12T00:00:00Z"))
        .lastDay,
    ).toBe("2026-12-14");
  });

  it("shortens the extension when the checkout moves earlier", () => {
    const moved = { ...base, checkoutDate: "2026-12-11", extendedUntil: "2027-01-13" };
    expect(benefitCodeValidity(moved, at("2026-12-12T00:00:00Z")).lastDay).toBe("2027-01-10");
  });

  it("follows a later checkout past the extension", () => {
    const moved = { ...base, checkoutDate: "2026-12-20", extendedUntil: "2026-12-16" };
    expect(benefitCodeValidity(moved, at("2026-12-12T00:00:00Z")).lastDay).toBe("2026-12-20");
  });

  it("is never valid once revoked", () => {
    const revoked = { ...base, revokedAt: at("2026-12-11T00:00:00Z") };
    expect(benefitCodeValidity(revoked, at("2026-12-12T12:00:00Z")).state).toBe("revoked");
  });
});

describe("maxExtensionDate", () => {
  it("is checkout plus 30 days, across months and years", () => {
    expect(CODE_EXTENSION_DAYS).toBe(30);
    expect(maxExtensionDate("2026-12-14")).toBe("2027-01-13");
    expect(maxExtensionDate("2028-02-10")).toBe("2028-03-11");
  });
});
