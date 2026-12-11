import { describe, expect, it } from "vitest";
import { dayWindow, firstSteps, guideState, questionReason } from "../../src/host/index.js";

describe("guideState (spec 032a FR-010)", () => {
  it("reads published, else the completeness", () => {
    expect(guideState({ status: "published", completeness: 92 })).toEqual({ kind: "published" });
    expect(guideState({ status: "draft", completeness: 60 })).toEqual({
      kind: "unfinished",
      completeness: 60,
    });
    expect(guideState({ status: "unpublished", completeness: 100 })).toEqual({
      kind: "unfinished",
      completeness: 100,
    });
    expect(guideState(null)).toEqual({ kind: "unfinished", completeness: 0 });
  });
});

describe("questionReason (FR-021)", () => {
  it("maps the two unanswered reasons and nothing else", () => {
    expect(questionReason("not_confident")).toBe("no_info");
    expect(questionReason("monthly_limit")).toBe("reply_cap");
    for (const other of ["emergency", "limit", "toString", "", null, undefined]) {
      expect(questionReason(other)).toBeNull();
    }
  });
});

describe("firstSteps (FR-009)", () => {
  const facts = { property: true, guide: true, calendar: false, share: false, payout: false };
  it("lists five steps with the payout step, four without", () => {
    expect(firstSteps(facts, true).map((s) => s.key)).toEqual([
      "property",
      "guide",
      "calendar",
      "share",
      "payout",
    ]);
    expect(firstSteps(facts, false)).toEqual([
      { key: "property", done: true },
      { key: "guide", done: true },
      { key: "calendar", done: false },
      { key: "share", done: false },
    ]);
  });
});

describe("dayWindow (FR-007)", () => {
  it("follows the house's zone across midnight and month ends", () => {
    // 05:30 UTC on 1 Dec is still 30 Nov in Costa Rica (UTC−6).
    const now = new Date("2026-12-01T05:30:00Z");
    expect(dayWindow("America/Costa_Rica", now)).toEqual({
      today: "2026-11-30",
      tomorrow: "2026-12-01",
    });
    expect(dayWindow("UTC", now)).toEqual({ today: "2026-12-01", tomorrow: "2026-12-02" });
    expect(dayWindow("UTC", new Date("2026-12-31T12:00:00Z"))).toEqual({
      today: "2026-12-31",
      tomorrow: "2027-01-01",
    });
  });
});
