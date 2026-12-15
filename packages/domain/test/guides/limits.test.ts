import { describe, expect, it } from "vitest";
import {
  assistantTestLimitKey,
  guideAiDailyLimit,
  guideAiLimitKey,
  guideAiLimitResetsAt,
  mediaStorageLimitBytes,
  revealLimitKey,
} from "../../src/guides/limits.js";

/** Guide limits (feature 003 FR-064, FR-065, FR-018, T016). */
describe("guide limits", () => {
  it("allows 50 AI requests per allowed property per day, at least 100, unless overridden", () => {
    expect(guideAiDailyLimit(2)).toBe(100);
    expect(guideAiDailyLimit(40)).toBe(2000);
    expect(guideAiDailyLimit(40, 300)).toBe(300);
  });

  it("allows 1 GB of media per allowed property, unless overridden in MB", () => {
    expect(mediaStorageLimitBytes(2)).toBe(2 * 1024 * 1024 * 1024);
    expect(mediaStorageLimitBytes(2, 500)).toBe(500 * 1024 * 1024);
  });

  it("counts per Costa Rica day and resets at the next Costa Rica midnight (FR-038b)", () => {
    // 17 Nov 23:59 in Costa Rica is 18 Nov 05:59 UTC.
    const late = new Date("2026-11-18T05:59:00Z");
    expect(guideAiLimitKey("ws", late)).toBe("guide-ai:ws:2026-11-17");
    expect(assistantTestLimitKey("ws", late)).toBe("assistant-test:ws:2026-11-17");
    expect(guideAiLimitResetsAt(late).toISOString()).toBe("2026-11-18T06:00:00.000Z");
    // 18 Nov 00:00 in Costa Rica starts the next day.
    const midnight = new Date("2026-11-18T06:00:00Z");
    expect(guideAiLimitKey("ws", midnight)).toBe("guide-ai:ws:2026-11-18");
    expect(assistantTestLimitKey("ws", midnight)).toBe("assistant-test:ws:2026-11-18");
    expect(guideAiLimitResetsAt(midnight).toISOString()).toBe("2026-11-19T06:00:00.000Z");
    // Across the year: 31 Dec 21:00 in Costa Rica.
    const newYearsEve = new Date("2027-01-01T03:00:00Z");
    expect(guideAiLimitKey("ws", newYearsEve)).toBe("guide-ai:ws:2026-12-31");
    expect(guideAiLimitResetsAt(newYearsEve).toISOString()).toBe("2027-01-01T06:00:00.000Z");
  });

  it("counts reveals per member and workspace", () => {
    expect(revealLimitKey("ws", "user")).toBe("reveal:ws:user");
  });
});
