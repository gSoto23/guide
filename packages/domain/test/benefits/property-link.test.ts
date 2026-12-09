import { describe, expect, it } from "vitest";
import { stayForPropertyLink } from "../../src/index.js";

/** Spec 028 Edge Cases and research R9: which stay's code the property link shows. */
const property = { timeZone: "America/Costa_Rica", checkoutTime: "11:00" };
const stay = (
  id: string,
  checkInDate: string,
  checkoutDate: string,
  checkoutTime: string | null = null,
) => ({
  id,
  checkInDate,
  checkoutDate,
  checkoutTime,
});
const at = (iso: string) => new Date(iso);

describe("stayForPropertyLink", () => {
  const departing = stay("departing", "2026-12-10", "2026-12-14");
  const arriving = stay("arriving", "2026-12-14", "2026-12-18");

  it("shows the departing stay on a changeover day until its checkout time", () => {
    // 10:59 local = 16:59 UTC
    expect(
      stayForPropertyLink([arriving, departing], property, at("2026-12-14T16:59:00Z"))?.id,
    ).toBe("departing");
    expect(
      stayForPropertyLink([arriving, departing], property, at("2026-12-14T17:00:00Z"))?.id,
    ).toBe("arriving");
  });

  it("uses the stay's own checkout time, then the property's, then 23:59", () => {
    const late = stay("late", "2026-12-10", "2026-12-14", "13:00");
    expect(stayForPropertyLink([late, arriving], property, at("2026-12-14T18:30:00Z"))?.id).toBe(
      "late",
    );
    const noTimes = { timeZone: "America/Costa_Rica", checkoutTime: null };
    expect(
      stayForPropertyLink([departing, arriving], noTimes, at("2026-12-15T05:58:00Z"))?.id,
    ).toBe("departing");
  });

  it("shows the stay that started first when two overlap by more than a day", () => {
    const first = stay("first", "2026-12-10", "2026-12-16");
    const second = stay("second", "2026-12-12", "2026-12-18");
    expect(stayForPropertyLink([second, first], property, at("2026-12-13T12:00:00Z"))?.id).toBe(
      "first",
    );
    expect(stayForPropertyLink([second, first], property, at("2026-12-16T18:00:00Z"))?.id).toBe(
      "second",
    );
  });

  it("shows nothing before check-in day or after checkout", () => {
    expect(stayForPropertyLink([departing], property, at("2026-12-10T05:59:00Z"))).toBeNull();
    expect(stayForPropertyLink([departing], property, at("2026-12-14T17:00:00Z"))).toBeNull();
    expect(stayForPropertyLink([], property, at("2026-12-12T12:00:00Z"))).toBeNull();
  });
});
