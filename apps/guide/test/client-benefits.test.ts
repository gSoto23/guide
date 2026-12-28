import { describe, expect, it } from "vitest";
import { QR_PATH_PATTERN, type CodeState } from "@guidesk/contracts";
import { BENEFIT_CODE_PATTERN, formatBenefitCodeForSpeech, formatColones } from "@guidesk/domain";
import {
  CODE,
  colones,
  offlineCopy,
  QR_PATH,
  readCopy,
  rememberedRadius,
  reportErrors,
  shortfall,
  spelled,
  todayIn,
} from "../src/client/benefits.js";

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

/** A day during the stay of `ACTIVE`. */
const TODAY = "2026-12-12";

describe("the offline copy (FR-018, SEC-04)", () => {
  it("keeps the code and its QR, and reads them back", () => {
    expect(readCopy(offlineCopy(ACTIVE), TODAY)).toEqual(ACTIVE);
    // Still active on its last day.
    expect(readCopy(offlineCopy(ACTIVE), "2026-12-14")).toEqual(ACTIVE);
    expect(readCopy(offlineCopy({ state: "expired", validUntil: "2026-12-01" }), TODAY)).toEqual({
      state: "expired",
      validUntil: "2026-12-01",
    });
    expect(readCopy(offlineCopy({ state: "none" }), TODAY)).toEqual({ state: "none" });
    // A copy kept before 2026-12-27 may say «upcoming»: it draws nothing until the API answers.
    expect(readCopy(JSON.stringify({ state: "upcoming", validFrom: "2026-12-20" }), TODAY)).toEqual(
      { state: "none" },
    );
  });

  it("reads a kept code as expired once its last day has passed (FR-012)", () => {
    expect(readCopy(offlineCopy(ACTIVE), "2026-12-15")).toEqual({
      state: "expired",
      validUntil: "2026-12-14",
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
      expect(readCopy(raw, TODAY), String(raw)).toBeNull();
    }
  });
});

describe("helpers shared with the server", () => {
  it("checks the QR path as the contracts do", () => {
    expect(QR_PATH.source).toBe(QR_PATH_PATTERN.source);
  });

  it("checks the code as the domain does", () => {
    expect(CODE.source).toBe(BENEFIT_CODE_PATTERN.source);
  });

  it("spells the code as the domain does", () => {
    expect(spelled("LF-7Q4M-2HXP")).toBe(formatBenefitCodeForSpeech("LF-7Q4M-2HXP"));
  });

  it("writes colones as the domain does", () => {
    for (const lang of ["es", "en"] as const) {
      expect(colones(12_500, lang)).toBe(formatColones(12_500, lang));
    }
  });

  it("dates in the house's time zone, not UTC", () => {
    // 21:30 in Costa Rica on 11 December is already 12 December in UTC.
    const evening = new Date("2026-12-12T03:30:00Z");
    expect(todayIn("America/Costa_Rica", evening)).toBe("2026-12-11");
    expect(todayIn("UTC", evening)).toBe("2026-12-12");
    expect(todayIn("Not/AZone", evening)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("says how many points a souvenir still needs", () => {
    expect(shortfall(60, 30)).toBe(30);
    expect(shortfall(60, 60)).toBe(0);
    expect(shortfall(20, 90)).toBe(0);
  });
});

describe("the missing-purchase form's own checks (WCAG 3.3.1)", () => {
  const filled = {
    businessId: "b1",
    purchaseDate: "2026-12-11",
    approxAmountCrc: "12000",
    note: "",
  };

  it("names each empty or out-of-range field", () => {
    expect(reportErrors(filled)).toEqual({});
    expect(
      reportErrors({ businessId: "", purchaseDate: "", approxAmountCrc: "", note: "" }),
    ).toEqual({
      businessId: "business_required",
      purchaseDate: "date_required",
      approxAmountCrc: "amount_out_of_range",
    });
    expect(reportErrors({ ...filled, approxAmountCrc: "0" })).toEqual({
      approxAmountCrc: "amount_out_of_range",
    });
    expect(reportErrors({ ...filled, approxAmountCrc: "5000001" })).toEqual({
      approxAmountCrc: "amount_out_of_range",
    });
    expect(reportErrors({ ...filled, approxAmountCrc: "12.5" })).toEqual({
      approxAmountCrc: "amount_out_of_range",
    });
    expect(reportErrors({ ...filled, note: "x".repeat(501) })).toEqual({ note: "note_too_long" });
  });
});

describe("the distance G4 keeps for the browser session (FR-011a)", () => {
  const G4 = "https://guide.test/g/abc/es/benefits";
  const memory = () => {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    };
  };

  it("remembers a distance chosen in the address and stays on the page", () => {
    const storage = memory();
    expect(rememberedRadius(`${G4}?r=50&c=food`, "abc", storage)).toBeNull();
    expect(storage.getItem("guidesk_benefits_radius_abc")).toBe("50");
  });

  it("opens the tab bar's G4 at the remembered distance, keeping the category", () => {
    const storage = memory();
    rememberedRadius(`${G4}?r=country`, "abc", storage);
    expect(rememberedRadius(G4, "abc", storage)).toBe(`${G4}?r=country`);
    expect(rememberedRadius(`${G4}?c=tours`, "abc", storage)).toBe(`${G4}?c=tours&r=country`);
    // Per guide link.
    expect(rememberedRadius("https://guide.test/g/xyz/es/benefits", "xyz", storage)).toBeNull();
  });

  it("ignores what it does not offer and stays at the default without moving", () => {
    const storage = memory();
    rememberedRadius(`${G4}?r=15`, "abc", storage);
    expect(storage.getItem("guidesk_benefits_radius_abc")).toBeNull();
    storage.setItem("guidesk_benefits_radius_abc", "<script>");
    expect(rememberedRadius(G4, "abc", storage)).toBeNull();
    storage.setItem("guidesk_benefits_radius_abc", "10");
    expect(rememberedRadius(G4, "abc", storage)).toBeNull();
  });
});
