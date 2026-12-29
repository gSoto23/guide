import { describe, expect, it } from "vitest";
import {
  languageList,
  NO_COUNT_FRAGMENT,
  placeLine,
} from "../components/admin/account-house-sheet";

/** Spec 046 FR-B03: the house sheet's lines, as drawing 2 writes them. */
describe("the house sheet's lines (spec 046)", () => {
  it("names the guide's languages in the portal's language, joined with «y»", () => {
    expect(languageList("es", ["es", "en"])).toBe("Español e inglés");
    expect(languageList("en", ["es", "en"])).toBe("Spanish and English");
    expect(languageList("es", ["en"])).toBe("Inglés");
    expect(languageList("es", [])).toBeNull();
  });

  it("writes the place as the zone and the country's name", () => {
    expect(placeLine("es", "San José", "CR")).toBe("San José, Costa Rica");
    expect(placeLine("en", "Sámara", "cr")).toBe("Sámara, Costa Rica");
    expect(placeLine("es", null, "CR")).toBe("Costa Rica");
    expect(placeLine("es", "Sámara", null)).toBe("Sámara");
    expect(placeLine("es", null, null)).toBeNull();
  });

  it("opens the guide with the fragment the guide script skips", () => {
    expect(NO_COUNT_FRAGMENT).toBe("#sin-conteo");
  });
});
