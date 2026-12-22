import { describe, expect, it } from "vitest";
import { nextStep, readPending, RETRY_SECONDS } from "../src/client/reservation.js";

/**
 * Spec 040 FR-H01 to FR-H04: what the reservation look decides. The page itself (the address, the
 * status line, the house note) is covered end to end, as for the stay link's exchange.
 */
const ID = "demohousedemohousedemohous";

describe("the reservation look", () => {
  it("opens the guide with the API's notice", () => {
    expect(
      nextStep({ result: "open", guideUrl: `/g/${ID}/es`, notice: "device_limit" }, 2),
    ).toEqual({ kind: "open", guideUrl: `/g/${ID}/es`, notice: "device_limit" });
  });

  it("looks again after 30 s, 1 min, 2 min and 4 min, then stops (FR-H03)", () => {
    expect(RETRY_SECONDS).toEqual([30, 60, 120, 240]);
    const steps = [0, 1, 2, 3, 4].map((waited) => nextStep({ result: "waiting" }, waited));
    expect(steps).toEqual([
      { kind: "retry", seconds: 30 },
      { kind: "retry", seconds: 60 },
      { kind: "retry", seconds: 120 },
      { kind: "retry", seconds: 240 },
      { kind: "not_found" },
    ]);
  });

  it("shows the house for a code that can't open anything", () => {
    expect(nextStep({ result: "invalid" }, 0)).toEqual({ kind: "house" });
  });

  it("resumes only this house's look after a reload", () => {
    const kept = JSON.stringify({ publicId: ID, reference: "HM2A4B6C8D", waited: 2 });
    expect(readPending(kept, ID)).toEqual({ reference: "HM2A4B6C8D", waited: 2 });
    expect(readPending(kept, "b".repeat(26))).toBeNull();
    expect(readPending(null, ID)).toBeNull();
    expect(readPending("{", ID)).toBeNull();
    expect(readPending(JSON.stringify({ publicId: ID, reference: 5, waited: 0 }), ID)).toBeNull();
  });
});
