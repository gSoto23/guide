import { describe, expect, it } from "vitest";
import { aiState, askMoreHref, formatRenewal, mixParts, share, usdAmount } from "../lib/plan";

/** Plan helpers (feature 011; top-ups from feature 019 US4). */
describe("AI reply state", () => {
  it("is ok below 80%, a warning from 80%, and paused or on a top-up when used up", () => {
    expect(aiState({ used: 399, limit: 500 }, 0)).toBe("ok");
    expect(aiState({ used: 400, limit: 500 }, 0)).toBe("warning");
    expect(aiState({ used: 499, limit: 500 }, 0)).toBe("warning");
    expect(aiState({ used: 500, limit: 500 }, 0)).toBe("paused");
    expect(aiState({ used: 512, limit: 500 }, 238)).toBe("topUp");
    expect(aiState({ used: 499, limit: 500 }, 238)).toBe("warning");
  });

  it("caps meters at 100%", () => {
    expect(share(238, 250)).toBe(95);
    expect(share(600, 500)).toBe(100);
  });

  it("builds a mail link with an encoded subject", () => {
    expect(askMoreHref("planes@example.com", "Más respuestas de IA para el workspace 1")).toBe(
      "mailto:planes@example.com?subject=M%C3%A1s%20respuestas%20de%20IA%20para%20el%20workspace%201",
    );
  });

  it("writes USD from cents, with decimals only when needed (spec 034a FR-012)", () => {
    expect(usdAmount("es", 2000)).toBe("20");
    expect(usdAmount("en", 450)).toBe("4.50");
    expect(usdAmount("es", 450)).toBe("4,50");
    expect(usdAmount("en", 0)).toBe("0");
  });

  it("dates the renewal in Costa Rica time, with no time of day (spec 035 FR-038)", () => {
    expect(formatRenewal("es", "2027-01-01T06:00:00.000Z")).toBe("1 de enero");
    expect(formatRenewal("en", "2027-01-01T06:00:00.000Z")).toBe("January 1");
    // Midnight UTC on the 1st is still the 31st in Costa Rica.
    expect(formatRenewal("es", "2027-01-01T00:00:00.000Z")).toBe("31 de diciembre");
  });

  it("lists the plan mix Pro first, leaving out plans with no house (spec 034a FR-010)", () => {
    expect(mixParts({ free: 1, pro: 2, business: 1 })).toEqual([
      { plan: "pro", count: 2 },
      { plan: "business", count: 1 },
      { plan: "free", count: 1 },
    ]);
    expect(mixParts({ free: 0, pro: 0, business: 0 })).toEqual([]);
  });
});
