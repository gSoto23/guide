import { describe, expect, it } from "vitest";
import { minutesLeft, SUPPORT_TABS, supportPathOpen, usdPrice } from "../lib/support";
import {
  SUPPORT_REASON_MAX,
  supportLanding,
  supportReasonValid,
} from "../components/admin/support-entry-dialog";

/** Spec 046 part C in the portal: support mode's countdown, open pages and entry dialog. */
const HOUSE = "3f6c2a1e-8b7d-4c2e-9f1a-0d5e6b7c8a91";
const SECTION = "0d5e6b7c-8a91-4c2e-9f1a-3f6c2a1e8b7d";

describe("the banner's countdown (FR-C31)", () => {
  const at = Date.parse("2026-12-28T15:00:00.000Z");
  it("rounds up to whole minutes and stops at 0", () => {
    expect(minutesLeft("2026-12-28T16:00:00.000Z", at)).toBe(60);
    expect(minutesLeft("2026-12-28T15:00:01.000Z", at)).toBe(1);
    expect(minutesLeft("2026-12-28T15:00:00.000Z", at)).toBe(0);
    expect(minutesLeft("2026-12-28T14:00:00.000Z", at)).toBe(0);
  });
});

describe("the pages support may open (FR-C32, FR-C34)", () => {
  it("opens the houses, a house's data, guide and extras, the blank form and the catalog", () => {
    for (const path of [
      "/es/properties",
      "/es/properties/new/blank",
      `/es/properties/${HOUSE}`,
      `/en/properties/${HOUSE}/details`,
      `/es/properties/${HOUSE}/extras`,
      `/es/properties/${HOUSE}/guide`,
      `/es/properties/${HOUSE}/guide/preview`,
      `/es/properties/${HOUSE}/guide/locked-fields`,
      `/es/properties/${HOUSE}/guide/translations`,
      `/es/properties/${HOUSE}/guide/versions`,
      `/es/properties/${HOUSE}/guide/sections/${SECTION}`,
      "/es/extras/catalog",
      "/es/extras/catalog/new",
      "/es/extras/catalog/edit/",
    ]) {
      expect(supportPathOpen(path), path).toBe(true);
    }
  });

  it("closes stays, money, sharing, settings, imports and the interview", () => {
    for (const path of [
      "/es",
      "/es/home",
      "/es/calendar",
      "/es/questions",
      "/es/earnings",
      "/es/analytics",
      "/es/settings",
      "/es/account",
      "/es/extras",
      "/es/extras/history",
      "/es/properties/new",
      "/es/properties/new/csv",
      `/es/properties/${HOUSE}/share`,
      `/es/properties/${HOUSE}/settings`,
      `/es/properties/${HOUSE}/guide/interview`,
      `/es/properties/${HOUSE}/guide/sections/not-an-id`,
      "/es/properties/not-an-id",
    ]) {
      expect(supportPathOpen(path), path).toBe(false);
    }
  });

  it("keeps the house tabs without stays, sharing or settings", () => {
    expect(SUPPORT_TABS).toEqual(["summary", "guide", "preview", "extras"]);
  });
});

describe("the entry dialog (FR-C02)", () => {
  it("asks for a reason of 3 to 200 characters, spaces aside", () => {
    expect(supportReasonValid("")).toBe(false);
    expect(supportReasonValid("  ab  ")).toBe(false);
    expect(supportReasonValid("Fotos")).toBe(true);
    expect(supportReasonValid("a".repeat(SUPPORT_REASON_MAX))).toBe(true);
    expect(supportReasonValid("a".repeat(SUPPORT_REASON_MAX + 1))).toBe(false);
  });

  it("lands on the house, or on the blank form for «Agregar casa»", () => {
    expect(supportLanding("es", HOUSE)).toBe(`/es/properties/${HOUSE}`);
    expect(supportLanding("en", null)).toBe("/en/properties/new/blank");
  });
});

describe("the new house's price (FR-C17)", () => {
  it("shows whole dollars without decimals and cents with two", () => {
    expect(usdPrice("es", 500)).toBe("USD\u00a05");
    expect(usdPrice("es", 750)).toBe("USD\u00a07,50");
    expect(usdPrice("en", 750)).toBe("USD\u00a07.50");
  });
});
