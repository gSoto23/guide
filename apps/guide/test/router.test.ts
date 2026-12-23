import { describe, expect, it } from "vitest";
import { REMOVED_GUIDE_ROUTES } from "../src/handler.js";
import { fixtureHandler, FIXTURE_PUBLIC_ID, get } from "./helpers.js";

/** The guest app's routes and cache policies (feature 004 T017, contracts/guide-web.md). */
const handle = fixtureHandler();

describe("guest app routes", () => {
  it("redirects the bare property link by language cookie, then Accept-Language (R10)", async () => {
    const byHeader = await handle(
      get(`/g/${FIXTURE_PUBLIC_ID}`, { "accept-language": "en-US,en;q=0.9" }),
    );
    expect(byHeader.status).toBe(302);
    expect(byHeader.headers.get("location")).toBe(`/g/${FIXTURE_PUBLIC_ID}/en`);
    expect(byHeader.headers.get("cache-control")).toBe("private, no-store");
    const byCookie = await handle(
      get(`/g/${FIXTURE_PUBLIC_ID}`, { "accept-language": "en", cookie: "guidesk_lang=es" }),
    );
    expect(byCookie.headers.get("location")).toBe(`/g/${FIXTURE_PUBLIC_ID}/es`);
    const fallback = await handle(get(`/g/${FIXTURE_PUBLIC_ID}`, { "accept-language": "fr-FR" }));
    expect(fallback.headers.get("location")).toBe(`/g/${FIXTURE_PUBLIC_ID}/es`);
  });

  it("takes the link's own language first, and only a guide language (spec 042 FR-011)", async () => {
    const asked = await handle(
      get(`/g/${FIXTURE_PUBLIC_ID}?lang=en`, {
        "accept-language": "es",
        cookie: "guidesk_lang=es",
      }),
    );
    expect(asked.headers.get("location")).toBe(`/g/${FIXTURE_PUBLIC_ID}/en`);
    // The link wins only when it's opened: the guest's own choice is never overwritten.
    expect(asked.headers.get("set-cookie")).toBeNull();
    const later = await handle(get(`/g/${FIXTURE_PUBLIC_ID}`, { cookie: "guidesk_lang=es" }));
    expect(later.headers.get("location")).toBe(`/g/${FIXTURE_PUBLIC_ID}/es`);
    // Anything else behaves exactly like no value, by cookie and by browser alike.
    const variants: Record<string, string>[] = [
      { cookie: "guidesk_lang=en" },
      { "accept-language": "en" },
      {},
    ];
    for (const headers of variants) {
      const none = await handle(get(`/g/${FIXTURE_PUBLIC_ID}`, headers));
      for (const lang of ["", "fr", "EN", "en/../x", "//evil.example"]) {
        const ignored = await handle(
          get(`/g/${FIXTURE_PUBLIC_ID}?lang=${encodeURIComponent(lang)}`, headers),
        );
        expect(ignored.status, lang).toBe(none.status);
        expect([...ignored.headers], lang).toEqual([...none.headers]);
      }
    }
  });

  it("serves guide pages never cached, kept for offline reading (spec 040 FR-H06)", async () => {
    for (const path of ["", "/emergency", "/00000000-0000-4000-8000-000000000001"]) {
      const response = await handle(get(`/g/${FIXTURE_PUBLIC_ID}/es${path}`));
      expect(response.status, path).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.get("x-guidesk-offline")).toBe("keep");
      expect(response.headers.get("content-type")).toContain("text/html");
    }
  });

  it("answers unknown guides, sections, and languages with the unavailable page", async () => {
    for (const path of [
      "/g/abcdefghijklmnopqrstuvwxyz/es",
      `/g/${FIXTURE_PUBLIC_ID}/fr`,
      `/g/${FIXTURE_PUBLIC_ID}/es/00000000-0000-4000-8000-0000000000ff`,
      `/g/${FIXTURE_PUBLIC_ID}/es/not-a-section`,
      "/nothing/here",
    ]) {
      const response = await handle(get(path));
      expect(response.status, path).toBe(404);
      const body = await response.text();
      expect(body).toContain("Esta guía no está disponible");
      expect(body).not.toContain("Casa Demo");
    }
  });

  it("serves the exchange page without looking the token up, never cached (R5)", async () => {
    const response = await handle(get(`/s/${"A".repeat(43)}`));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.text();
    expect(body).toContain('id="exchange"');
    expect(body).toContain("<noscript>");
    expect(body).not.toContain("A".repeat(43));
  });

  it("serves the service worker, manifest, offline page, and root", async () => {
    const sw = await handle(get("/sw.js"));
    expect(sw.status).toBe(200);
    expect(sw.headers.get("cache-control")).toBe("no-cache");
    expect(sw.headers.get("content-type")).toContain("javascript");
    // The worker's own policy governs its fetches: photos it re-fetches follow the redirect to the
    // media bucket under connect-src (031b T034 recheck, 2026-12-15).
    expect(sw.headers.get("content-security-policy")).toContain(
      "connect-src 'self' https://media.example.com;",
    );
    // The script carries a stamp of that policy, so a policy change ships a new worker to guides
    // that already installed one (031b T034, 2026-12-15).
    const script = await sw.text();
    expect(script).toMatch(/^\/\/ policy [0-9a-f]{16}\n/);
    const otherHosts = fixtureHandler({
      mediaOrigins: ["https://media.example.com", "https://b.example.com"],
    });
    const other = await (await otherHosts(get("/sw.js"))).text();
    expect(other.split("\n")[0]).not.toBe(script.split("\n")[0]);
    expect(other.slice(other.indexOf("\n"))).toBe(script.slice(script.indexOf("\n")));
    const manifest = await handle(get("/manifest.webmanifest"));
    expect(((await manifest.json()) as { start_url: string }).start_url).toBe("/");
    expect((await handle(get("/offline"))).status).toBe(200);
    expect((await handle(get("/"))).status).toBe(200);
  });

  it("refuses other methods and path tricks", async () => {
    const post = await handle(new Request("http://127.0.0.1:3001/", { method: "POST" }));
    expect(post.status).toBe(405);
    expect((await handle(get("/assets/..%2F..%2Fpackage.json"))).status).toBe(404);
  });
});

/**
 * Spec 025 FR-012, FR-013 (T065) and spec 028 US2 scenario 11: old Explore links open Benefits
 * (which sends the guest home where the zone has none) until their end date.
 */
describe("removed guide routes", () => {
  it("redirects Explore and an experience to Benefits, without the query", async () => {
    for (const locale of ["es", "en"]) {
      const home = `/g/${FIXTURE_PUBLIC_ID}/${locale}`;
      for (const path of [
        `${home}/explore`,
        `${home}/explore/abc123`,
        `${home}/explore?next=https://evil.example`,
        `${home}/explore/abc123?next=https://evil.example`,
      ]) {
        const response = await handle(get(path));
        expect(response.status, path).toBe(302);
        expect(response.headers.get("location"), path).toBe(`${home}/benefits`);
        expect(response.headers.get("cache-control"), path).toBe("private, no-store");
      }
    }
  });

  it("keeps every redirect until its end date, and fails once the date has passed", () => {
    expect(REMOVED_GUIDE_ROUTES.map((route) => route.segment)).toEqual(["explore"]);
    for (const route of REMOVED_GUIDE_ROUTES) {
      expect(route.until).toBe("2027-03-08");
      expect(Date.parse(`${route.until}T23:59:59Z`), route.segment).toBeGreaterThan(Date.now());
    }
  });
});
