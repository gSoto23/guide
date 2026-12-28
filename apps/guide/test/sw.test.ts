import { describe, expect, it } from "vitest";
import {
  guideOf,
  markOffline,
  offlineAction,
  storableMedia,
  strategyFor,
} from "../src/client/sw-rules.js";

/** Service worker rules (feature 004 T056, research R9, SEC-04). */
const origin = "https://guide.example.com";
const at = (path: string) => new URL(path, origin);
const id = "abcdefghijklmnopqrstuvwxyz";

describe("service worker rules", () => {
  it("routes guide pages, static files, and media, and never stores other guest API calls", () => {
    expect(strategyFor(at(`/g/${id}/es`), "navigate", "GET", origin)).toBe("page");
    expect(
      strategyFor(
        at(`/g/${id}/en/00000000-0000-4000-8000-000000000001`),
        "navigate",
        "GET",
        origin,
      ),
    ).toBe("page");
    expect(strategyFor(at(`/g/${id}`), "navigate", "GET", origin)).toBe("navigate-other");
    expect(strategyFor(at("/assets/guide.abc.js"), "no-cors", "GET", origin)).toBe("static");
    expect(strategyFor(at(`/api/v1/guest/media/${id}/m/large`), "no-cors", "GET", origin)).toBe(
      "media",
    );
    for (const path of [
      "/api/v1/guest/session?publicId=x",
      "/api/v1/guest/reveals",
      `/api/v1/guest/guides/${id}`,
    ]) {
      expect(strategyFor(at(path), "cors", "GET", origin)).toBe("network");
    }
    expect(strategyFor(at("/api/v1/guest/reveals"), "cors", "POST", origin)).toBe("ignore");
    // Spec 044 FR-C04: the stay link to share is asked by POST and never kept, nor a GET to it.
    expect(strategyFor(at("/api/v1/guest/share-link"), "cors", "POST", origin)).toBe("ignore");
    expect(strategyFor(at("/api/v1/guest/share-link"), "cors", "GET", origin)).toBe("network");
    expect(strategyFor(new URL("https://elsewhere.example.com/x"), "navigate", "GET", origin)).toBe(
      "ignore",
    );
  });

  it("keeps a stay session's pages and forgets the house's once it shows alone (spec 040 FR-H06)", () => {
    expect(offlineAction(200, "basic", "keep")).toBe("keep");
    expect(offlineAction(200, "default", "keep")).toBe("keep");
    expect(offlineAction(200, "basic", "forget")).toBe("forget");
    expect(offlineAction(404, "basic", null)).toBe("forget");
    // Only what the guide server marks: no marker, a redirect or an error page changes nothing.
    expect(offlineAction(200, "basic", null)).toBe("none");
    expect(offlineAction(200, "basic", "yes")).toBe("none");
    expect(offlineAction(302, "basic", "keep")).toBe("none");
    expect(offlineAction(200, "opaqueredirect", "keep")).toBe("none");
    expect(offlineAction(429, "basic", "forget")).toBe("none");
    expect(storableMedia(0, "opaque")).toBe(true);
    expect(storableMedia(404, "basic")).toBe(false);
  });

  it("marks a saved page with its time, and only with a clean timestamp", () => {
    const html = '<html lang="es" data-offline-at="">';
    expect(markOffline(html, "2026-12-12T21:40:00.000Z")).toBe(
      '<html lang="es" data-offline-at="2026-12-12T21:40:00.000Z">',
    );
    expect(markOffline(html, '"><script>')).toBe('<html lang="es" data-offline-at="">');
  });

  it("keeps a saved page's map frame from loading, so its placeholder shows (spec 026 FR-006)", () => {
    const page =
      '<html data-offline-at=""><div class="map-box"><p class="map-placeholder">Casa</p>' +
      '<iframe src="https://www.google.com/maps/embed/v1/place?q=x" title="Mapa"></iframe></div>';
    const saved = markOffline(page, "2026-12-12T21:40:00.000Z");
    expect(saved).toContain(
      '<iframe data-src="https://www.google.com/maps/embed/v1/place?q=x" title="Mapa">',
    );
    expect(saved).not.toMatch(/<iframe[^>]*\ssrc=/);
    expect(markOffline(saved, "2026-12-12T21:40:00.000Z")).toBe(saved);
  });

  it("finds the guide a cached URL belongs to", () => {
    expect(guideOf(`/g/${id}/es/x`)).toBe(id);
    expect(guideOf(`/api/v1/guest/media/${id}/m/large`)).toBe(id);
    expect(guideOf("/offline")).toBeNull();
  });
});
