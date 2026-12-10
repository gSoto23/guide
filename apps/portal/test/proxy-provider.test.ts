import { describe, expect, it } from "vitest";
import { pickLocale, validateLinkTarget } from "../lib/provider/validate-link";

/** The guest's QR opens `/v/{code}`, with no locale (spec 029 research R12). */
describe("the QR link redirect", () => {
  it("goes to the result page in the cookie's language, else the browser's, else Spanish", () => {
    expect(validateLinkTarget("/v/LF-7K3Q-M9P2", "en", "es-CR")).toBe(
      "/en/provider/validate/LF-7K3Q-M9P2",
    );
    expect(validateLinkTarget("/v/LF-7K3Q-M9P2/", undefined, "en-US,en;q=0.9")).toBe(
      "/en/provider/validate/LF-7K3Q-M9P2",
    );
    expect(validateLinkTarget("/v/LF-7K3Q-M9P2", "fr", "de-DE, fr;q=0.8")).toBe(
      "/es/provider/validate/LF-7K3Q-M9P2",
    );
  });

  it("weighs the browser's languages and ignores refused ones", () => {
    expect(pickLocale(undefined, "fr;q=1, en;q=0.5, es;q=0.7")).toBe("es");
    expect(pickLocale(undefined, "en;q=0, es;q=0.1")).toBe("es");
    expect(pickLocale(undefined, "EN-gb")).toBe("en");
    expect(pickLocale(undefined, null)).toBe("es");
  });

  it("leaves every other path alone", () => {
    for (const path of ["/v", "/v/", "/v/a/b", "/es/v/LF-1", "/v/<x>", `/v/${"A".repeat(41)}`]) {
      expect(validateLinkTarget(path, undefined, null)).toBeNull();
    }
  });
});
