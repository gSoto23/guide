import { describe, expect, it } from "vitest";
import { benefitsUntil, lockState, stayLinkWorking } from "../../src/guest/lock-state.js";

const property = { timeZone: "America/Costa_Rica", checkInTime: "15:00", checkoutTime: "11:00" };
const stay = {
  status: "active" as const,
  checkInDate: "2026-12-12",
  checkoutDate: "2026-12-15",
  checkInTime: null,
  checkoutTime: null,
};
const link = { status: "active" as const };

describe("lock state (feature 004 research R6)", () => {
  it("is public without a session", () => {
    expect(lockState(null, new Date("2026-12-13T12:00:00Z")).state).toBe("public");
  });

  it("is before the window until 00:00 on the check-in day", () => {
    const result = lockState({ link, stay, property }, new Date("2026-12-12T05:59:59Z"));
    expect(result.state).toBe("before");
    expect(result.window?.opensAt.toISOString()).toBe("2026-12-12T06:00:00.000Z");
  });

  it("is inside from the opening to checkout plus 2 hours", () => {
    expect(lockState({ link, stay, property }, new Date("2026-12-12T06:00:00Z")).state).toBe(
      "inside",
    );
    expect(lockState({ link, stay, property }, new Date("2026-12-15T18:59:59Z")).state).toBe(
      "inside",
    );
  });

  it("is ended after the window, and for revoked, replaced, cancelled, or hidden stays", () => {
    const during = new Date("2026-12-13T12:00:00Z");
    expect(lockState({ link, stay, property }, new Date("2026-12-15T19:00:00Z")).state).toBe(
      "ended",
    );
    expect(lockState({ link: { status: "revoked" }, stay, property }, during).state).toBe("ended");
    expect(lockState({ link: { status: "replaced" }, stay, property }, during).state).toBe("ended");
    expect(
      lockState({ link, stay: { ...stay, status: "cancelled" }, property }, during).state,
    ).toBe("ended");
    expect(lockState({ link, stay: { ...stay, status: "hidden" }, property }, during).state).toBe(
      "ended",
    );
  });

  it("says whether a stay link still works", () => {
    expect(stayLinkWorking({ link, stay, property }, new Date("2026-12-01T00:00:00Z"))).toBe(true);
    expect(stayLinkWorking({ link, stay, property }, new Date("2026-12-16T00:00:00Z"))).toBe(false);
  });
});

/**
 * ADR-0017 (founder 2026-12-27): two windows on one stay link. The guide and every locked field
 * close 2 hours after checkout; Benefits work from the session's start to the end of the day 30
 * days after checkout, in the property's zone. Checkout 2026-12-15 in Costa Rica (UTC−6): the
 * guide closes at 2026-12-15T17:00Z + 2 h, Benefits at 2027-01-15T06:00Z.
 */
describe("the Benefits window beside the guide window (ADR-0017)", () => {
  const at = (iso: string) => new Date(iso);
  const both = (now: Date) => ({
    guide: lockState({ link, stay, property }, now).state,
    benefits: benefitsUntil({ link, stay, property }, now),
  });

  it("opens Benefits before arrival while the guide's locked fields wait", () => {
    expect(both(at("2026-12-01T12:00:00Z"))).toEqual({ guide: "before", benefits: "2027-01-14" });
  });

  it("keeps both during the stay", () => {
    expect(both(at("2026-12-13T12:00:00Z"))).toEqual({ guide: "inside", benefits: "2027-01-14" });
  });

  it("closes the guide 2 hours after checkout and keeps Benefits", () => {
    expect(both(at("2026-12-15T19:00:00Z"))).toEqual({ guide: "ended", benefits: "2027-01-14" });
  });

  it("keeps Benefits through the 30th day after checkout, in the property's zone", () => {
    expect(both(at("2027-01-15T05:59:59Z"))).toEqual({ guide: "ended", benefits: "2027-01-14" });
  });

  it("closes Benefits on the 31st day", () => {
    expect(both(at("2027-01-15T06:00:00Z"))).toEqual({ guide: "ended", benefits: null });
  });

  it("closes Benefits at once for a revoked or replaced link and a cancelled or hidden stay", () => {
    const during = at("2026-12-13T12:00:00Z");
    for (const status of ["revoked", "replaced"] as const) {
      expect(benefitsUntil({ link: { status }, stay, property }, during)).toBeNull();
    }
    for (const status of ["cancelled", "hidden"] as const) {
      expect(benefitsUntil({ link, stay: { ...stay, status }, property }, during)).toBeNull();
    }
  });
});
