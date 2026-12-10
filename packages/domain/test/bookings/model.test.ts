import { describe, expect, it } from "vitest";
import { BOOKING_VISIT_WINDOW_MS, visitOpen } from "../../src/index.js";

describe("visitOpen (R2, FR-022)", () => {
  const overAt = new Date("2026-12-10T02:00:00Z");
  const at = (ms: number) => new Date(overAt.getTime() + ms);

  it("opens at the booking's time and closes 24 hours later", () => {
    expect(visitOpen(overAt, at(-1))).toBe(false);
    expect(visitOpen(overAt, at(0))).toBe(true);
    expect(visitOpen(overAt, at(BOOKING_VISIT_WINDOW_MS - 1))).toBe(true);
    expect(visitOpen(overAt, at(BOOKING_VISIT_WINDOW_MS))).toBe(false);
  });
});
