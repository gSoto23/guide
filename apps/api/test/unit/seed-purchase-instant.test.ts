import { describe, expect, it } from "vitest";
import { purchaseInstant } from "../../src/seed/benefits-history.js";

/** Spec 045 FR-E01: the seed's purchases of today stay on today, even just after midnight. */
describe("a seeded purchase's time", () => {
  // Costa Rica is UTC−6 all year: 06:00 UTC is midnight there.
  const at = (iso: string) => new Date(iso);

  it("is never later than half an hour ago", () => {
    const now = at("2026-12-28T20:00:00Z");
    expect(purchaseInstant(at("2026-12-28T19:50:00Z"), now, true)).toEqual(
      at("2026-12-28T19:30:00Z"),
    );
    expect(purchaseInstant(at("2026-12-28T15:00:00Z"), now, true)).toEqual(
      at("2026-12-28T15:00:00Z"),
    );
  });

  it("keeps today's purchases on today just after midnight in Costa Rica", () => {
    const now = at("2026-12-28T06:12:00Z");
    expect(purchaseInstant(at("2026-12-28T18:00:00Z"), now, true)).toEqual(
      at("2026-12-28T06:05:00Z"),
    );
  });

  it("leaves an earlier day's purchases where they were", () => {
    const now = at("2026-12-28T06:12:00Z");
    expect(purchaseInstant(at("2026-12-27T21:00:00Z"), now, false)).toEqual(
      at("2026-12-27T21:00:00Z"),
    );
  });
});
