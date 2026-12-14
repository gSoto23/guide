import { describe, expect, it } from "vitest";
import {
  countedTopic,
  daysBetween,
  periodBounds,
  questionOutcome,
} from "../../src/analytics/index.js";

/** Feature 010 (T002) and spec 032c (T007): periods, days and question outcomes. */
describe("periods (research R2)", () => {
  it("ends today in the property's zone", () => {
    // 23:30 on 17 November in Costa Rica is already the 18th in UTC.
    const now = new Date("2026-11-18T05:30:00Z");
    expect(periodBounds(7, "America/Costa_Rica", now)).toEqual({
      today: "2026-11-17",
      from: "2026-11-11",
    });
    expect(periodBounds(7, null, now).today).toBe("2026-11-18");
    expect(periodBounds(90, "UTC", new Date("2026-03-01T12:00:00Z")).from).toBe("2025-12-02");
  });

  it("lists every day of a period, across months", () => {
    expect(daysBetween("2026-11-29", "2026-12-02")).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
    expect(daysBetween("2026-12-02", "2026-12-02")).toEqual(["2026-12-02"]);
    expect(daysBetween("2026-12-03", "2026-12-02")).toEqual([]);
    const { from, today } = periodBounds(30, "UTC", new Date("2026-12-14T12:00:00Z"));
    expect(daysBetween(from, today)).toHaveLength(30);
  });
});

describe("question outcomes (research R3)", () => {
  it("maps trace decisions to outcomes and leaves greetings out", () => {
    expect(questionOutcome("answered")).toBe("automatic");
    expect(questionOutcome("pointer")).toBe("automatic");
    expect(questionOutcome("held")).toBe("escalated");
    expect(questionOutcome("paused")).toBe("escalated");
    expect(questionOutcome("drafted")).toBeNull();
    expect(questionOutcome("greeting")).toBeNull();
  });

  it("counts real topics only", () => {
    expect(countedTopic("wifi")).toBe("wifi");
    expect(countedTopic("greeting")).toBeNull();
    expect(countedTopic(undefined)).toBe("other");
    expect(countedTopic("something_new")).toBe("other");
  });
});
