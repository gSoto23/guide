import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { bookingLinkTarget, pickLocale, validateLinkTarget } from "../lib/provider/validate-link";

// next-intl's ESM build doesn't load under Vitest; the links are answered before its routing.
vi.mock("next-intl/middleware", () => ({ default: () => () => NextResponse.next() }));

const { default: proxy } = await import("../proxy");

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

/** The WhatsApp message's booking link opens `/r/{token}`, with no locale (spec 030 D2). */
describe("the booking link redirect", () => {
  const token = "Ab3_-".repeat(8) + "xyz";

  it("goes to the panel's link page in the person's language, with no Referer", async () => {
    expect(bookingLinkTarget(`/r/${token}`, "en", null)).toBe(
      `/en/provider/bookings/link/${token}`,
    );
    const response = await proxy(
      new NextRequest(`https://portal.example/r/${token}`, {
        headers: { "accept-language": "es-CR,es;q=0.9" },
      }),
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      `https://portal.example/es/provider/bookings/link/${token}`,
    );
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("leaves every other path alone", () => {
    for (const path of [
      "/r",
      "/r/",
      `/r/${token}A`,
      "/r/short",
      `/es/r/${token}`,
      `/r/${token}/x`,
    ]) {
      expect(bookingLinkTarget(path, undefined, null), path).toBeNull();
    }
  });
});
