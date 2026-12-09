import { describe, expect, it } from "vitest";
import { QR_PATH_PATTERN, type CodeState } from "@guidesk/contracts";
import { formatBenefitCodeForSpeech } from "@guidesk/domain";
import { offlineCopy, QR_PATH, readCopy, shortfall, spelled } from "../src/client/benefits.js";

/**
 * Spec 028 T030: what the stay link's script keeps for offline use (FR-018, SEC-04) and the
 * helpers it shares with the server. The DOM work is covered end to end (benefits-guide e2e).
 */
const ACTIVE: CodeState = {
  state: "active",
  code: "LF-7Q4M-2HXP",
  validUntil: "2026-12-14",
  qr: { size: 25, path: "M2 2h7V3H2z" },
};

describe("the offline copy (FR-018, SEC-04)", () => {
  it("keeps the code and its QR, and reads them back", () => {
    expect(readCopy(offlineCopy(ACTIVE))).toEqual(ACTIVE);
    expect(readCopy(offlineCopy({ state: "expired", validUntil: "2026-12-01" }))).toEqual({
      state: "expired",
      validUntil: "2026-12-01",
    });
    expect(readCopy(offlineCopy({ state: "none" }))).toEqual({ state: "none" });
    expect(readCopy(offlineCopy({ state: "upcoming", validFrom: "2026-12-20" }))).toEqual({
      state: "none",
    });
  });

  it("copies the code's fields only, so nothing else the API sends is ever stored", () => {
    const sent = {
      ...ACTIVE,
      accessCode: "4821",
      wifiPassword: "secret",
      points: 120,
      qr: { ...ACTIVE.qr, extra: "x" },
    } as unknown as CodeState;
    const stored = JSON.parse(offlineCopy(sent)) as Record<string, unknown>;
    expect(Object.keys(stored).sort()).toEqual(["code", "qr", "state", "validUntil"]);
    expect(Object.keys(stored.qr as object).sort()).toEqual(["path", "size"]);
    expect(offlineCopy(sent)).not.toMatch(/4821|secret|120|extra/);
  });

  it("refuses a copy it would not draw", () => {
    for (const raw of [
      null,
      "",
      "not json",
      "[]",
      JSON.stringify({ ...ACTIVE, code: "<img src=x>" }),
      JSON.stringify({ ...ACTIVE, validUntil: "tomorrow" }),
      JSON.stringify({ ...ACTIVE, qr: { size: 25, path: '"/><script>' } }),
      JSON.stringify({ ...ACTIVE, qr: { size: "25", path: "M2 2h7V3H2z" } }),
      JSON.stringify({ state: "expired", validUntil: "<b>" }),
      JSON.stringify({ state: "other" }),
    ]) {
      expect(readCopy(raw), String(raw)).toBeNull();
    }
  });
});

describe("helpers shared with the server", () => {
  it("checks the QR path as the contracts do", () => {
    expect(QR_PATH.source).toBe(QR_PATH_PATTERN.source);
  });

  it("spells the code as the domain does", () => {
    expect(spelled("LF-7Q4M-2HXP")).toBe(formatBenefitCodeForSpeech("LF-7Q4M-2HXP"));
  });

  it("says how many points a souvenir still needs", () => {
    expect(shortfall(60, 30)).toBe(30);
    expect(shortfall(60, 60)).toBe(0);
    expect(shortfall(20, 90)).toBe(0);
  });
});
