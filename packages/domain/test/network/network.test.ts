import { describe, expect, it } from "vitest";
import {
  businessPaysBp,
  canChangeBusinessStatus,
  closedAllWeek,
  endsAfterMidnight,
  formatColones,
  formatPercentBp,
  hoursProblems,
  isStaffPasskeyRecent,
  missingBusinessData,
  normalizeBusinessLink,
  offerRuleViolations,
  offerTimeline,
  parsePercentToBp,
  statusNeedsReason,
  STAFF_PASSKEY_WINDOW_MS,
} from "../../src/index.js";

describe("business statuses (spec 027 FR-016)", () => {
  it("allows active ↔ warned, any to out, and out back to active", () => {
    expect(canChangeBusinessStatus("active", "warned")).toBe(true);
    expect(canChangeBusinessStatus("warned", "active")).toBe(true);
    expect(canChangeBusinessStatus("active", "out")).toBe(true);
    expect(canChangeBusinessStatus("warned", "out")).toBe(true);
    expect(canChangeBusinessStatus("out", "active")).toBe(true);
  });

  it("refuses the other moves", () => {
    expect(canChangeBusinessStatus("out", "warned")).toBe(false);
    expect(canChangeBusinessStatus("active", "active")).toBe(false);
    expect(canChangeBusinessStatus("out", "out")).toBe(false);
  });

  it("needs a reason to warn or take out, none to reactivate", () => {
    expect(statusNeedsReason("warned")).toBe(true);
    expect(statusNeedsReason("out")).toBe(true);
    expect(statusNeedsReason("active")).toBe(false);
  });

  it("lists what is missing («Faltan datos», FR-020)", () => {
    expect(missingBusinessData({ hasPin: false, hasCurrentOffer: false, readyPhotos: 0 })).toEqual([
      "pin",
      "offer",
      "photo",
    ]);
    expect(missingBusinessData({ hasPin: true, hasCurrentOffer: true, readyPhotos: 1 })).toEqual(
      [],
    );
  });
});

describe("offers in basis points (FR-021 to FR-024)", () => {
  const valid = { guestDiscountBp: 1000, guideskCommissionBp: 300, hostCommissionBp: 200 };

  it("sums what the business pays", () => {
    expect(businessPaysBp(valid)).toBe(500);
  });

  it("accepts the A2 example", () => {
    expect(offerRuleViolations(valid)).toEqual([]);
  });

  it("names each broken rule", () => {
    expect(offerRuleViolations({ ...valid, guestDiscountBp: 0 })).toEqual(["discount_min"]);
    expect(offerRuleViolations({ ...valid, guestDiscountBp: 10_001 })).toEqual(["discount_max"]);
    expect(offerRuleViolations({ ...valid, hostCommissionBp: -1 })).toContain("commission_min");
    expect(
      offerRuleViolations({ guestDiscountBp: 1000, guideskCommissionBp: 0, hostCommissionBp: 0 }),
    ).toEqual(["commissions_sum_min"]);
    expect(
      offerRuleViolations({
        guestDiscountBp: 1000,
        guideskCommissionBp: 3000,
        hostCommissionBp: 2001,
      }),
    ).toEqual(["commissions_sum_max"]);
    expect(offerRuleViolations({ ...valid, hostCommissionBp: 2.5 })).toEqual(["whole_bp"]);
  });

  it("accepts exactly 50 % of commissions and 100 % of discount", () => {
    expect(
      offerRuleViolations({
        guestDiscountBp: 10_000,
        guideskCommissionBp: 2500,
        hostCommissionBp: 2500,
      }),
    ).toEqual([]);
  });

  it("parses typed percentages with up to two decimals", () => {
    expect(parsePercentToBp("5,5")).toBe(550);
    expect(parsePercentToBp("2.25")).toBe(225);
    expect(parsePercentToBp("10")).toBe(1000);
    expect(parsePercentToBp(" 0,05 ")).toBe(5);
    expect(parsePercentToBp("2.255")).toBeNull();
    expect(parsePercentToBp("-1")).toBeNull();
    expect(parsePercentToBp("abc")).toBeNull();
  });

  it("formats with the locale's decimal mark", () => {
    expect(formatPercentBp(550, "es")).toBe("5,5 %");
    expect(formatPercentBp(550, "en")).toBe("5.5%");
    expect(formatPercentBp(1000, "es")).toBe("10 %");
    expect(formatPercentBp(225, "es")).toBe("2,25 %");
  });

  it("formats whole colones, grouped from four digits", () => {
    expect(formatColones(2500, "es")).toBe("₡2\u00a0500");
    expect(formatColones(1_000_000, "es")).toBe("₡1\u00a0000\u00a0000");
    expect(formatColones(2500, "en")).toBe("₡2,500");
    expect(formatColones(800, "es")).toBe("₡800");
    // Spec 039 review: a negated empty sum is −0, and it still reads «₡0».
    expect(formatColones(-0, "es")).toBe("₡0");
    expect(formatColones(-0, "en")).toBe("₡0");
  });

  it("derives each version's end and state from the start times", () => {
    const now = new Date("2026-12-09T12:00:00Z");
    const timeline = offerTimeline(
      [
        { id: "b", validFrom: new Date("2026-12-05T00:00:00Z") },
        { id: "a", validFrom: new Date("2026-12-01T00:00:00Z") },
        { id: "c", validFrom: new Date("2026-12-20T00:00:00Z") },
      ],
      now,
    );
    expect(timeline.map((v) => [v.id, v.state])).toEqual([
      ["c", "scheduled"],
      ["b", "current"],
      ["a", "previous"],
    ]);
    expect(timeline[1]?.validTo?.toISOString()).toBe("2026-12-20T00:00:00.000Z");
    expect(timeline[0]?.validTo).toBeNull();
  });
});

describe("opening hours (research R9)", () => {
  it("accepts closed days, one or two ranges, and a range past midnight", () => {
    const hours = {
      ...closedAllWeek(),
      mon: [
        { open: "11:00", close: "15:00" },
        { open: "17:00", close: "22:00" },
      ],
      fri: [{ open: "18:00", close: "02:00" }],
    };
    expect(hoursProblems(hours)).toEqual({});
    expect(endsAfterMidnight({ open: "18:00", close: "02:00" })).toBe(true);
    expect(endsAfterMidnight({ open: "11:00", close: "15:00" })).toBe(false);
  });

  it("refuses three ranges, bad times, empty ranges and overlaps", () => {
    const hours = {
      ...closedAllWeek(),
      mon: [
        { open: "08:00", close: "09:00" },
        { open: "10:00", close: "11:00" },
        { open: "12:00", close: "13:00" },
      ],
      tue: [{ open: "8:00", close: "09:00" }],
      wed: [{ open: "09:00", close: "09:00" }],
      thu: [
        { open: "11:00", close: "15:00" },
        { open: "14:00", close: "22:00" },
      ],
      fri: [
        { open: "20:00", close: "02:00" },
        { open: "01:00", close: "03:00" },
      ],
    };
    expect(hoursProblems(hours)).toEqual({
      mon: "too_many",
      tue: "format",
      wed: "empty_range",
      thu: "overlap",
    });
  });
});

describe("business links (spec edge cases)", () => {
  it("keeps https links to the named sites", () => {
    expect(normalizeBusinessLink("instagram", "https://www.instagram.com/soda.fortuna")).toBe(
      "https://www.instagram.com/soda.fortuna",
    );
    expect(normalizeBusinessLink("tiktok", "https://tiktok.com/@soda")).toBe(
      "https://tiktok.com/@soda",
    );
    expect(normalizeBusinessLink("website", "https://soda.example.cr/menu")).toBe(
      "https://soda.example.cr/menu",
    );
  });

  it("refuses other sites, http, credentials and ports", () => {
    expect(normalizeBusinessLink("instagram", "https://instagram.com.evil.example/x")).toBeNull();
    expect(normalizeBusinessLink("tiktok", "http://tiktok.com/@soda")).toBeNull();
    expect(normalizeBusinessLink("website", "https://user:pw@soda.example.cr")).toBeNull();
    expect(normalizeBusinessLink("website", "https://soda.example.cr:8443")).toBeNull();
    expect(normalizeBusinessLink("website", "javascript:alert(1)")).toBeNull();
  });
});

describe("staff passkey window (SEC-27)", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  it("accepts a passkey sign-in within 12 hours", () => {
    expect(
      isStaffPasskeyRecent("passkey", new Date(now.getTime() - STAFF_PASSKEY_WINDOW_MS), now),
    ).toBe(true);
  });
  it("refuses an older passkey sign-in, another method, or none", () => {
    expect(
      isStaffPasskeyRecent(
        "passkey",
        new Date(now.getTime() - STAFF_PASSKEY_WINDOW_MS - 60_000),
        now,
      ),
    ).toBe(false);
    expect(isStaffPasskeyRecent("email_otp", now, now)).toBe(false);
    expect(isStaffPasskeyRecent("google", now, now)).toBe(false);
    expect(isStaffPasskeyRecent(null, null, now)).toBe(false);
  });
});
