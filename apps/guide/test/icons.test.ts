import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { FIXED_ICONS, loadAssets } from "../src/assets.js";
import { strategyFor } from "../src/client/sw-rules.js";
import { createHandler } from "../src/handler.js";
import { FIXTURE_PUBLIC_ID, get } from "./helpers.js";

/**
 * Spec 036b GH-4 (T023, FR-041): the Selva icons reach every tab. Pages and the install manifest
 * link the icons under content-hashed names, served for a year; the old fixed names are checked on
 * every use, and the service worker no longer keeps them.
 */
const dir = mkdtempSync(join(tmpdir(), "guide-icons-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const HASHED = {
  "icons/favicon.svg": "assets/favicon.0123456789.svg",
  "icons/apple-touch-icon.png": "assets/apple-touch-icon.0123456789.png",
  "icons/icon-192.png": "assets/icon-192.0123456789.png",
  "icons/icon-512.png": "assets/icon-512.0123456789.png",
  "icons/icon-maskable-512.png": "assets/icon-maskable-512.0123456789.png",
};
mkdirSync(join(dir, "assets"));
mkdirSync(join(dir, "icons"));
writeFileSync(join(dir, "assets-manifest.json"), JSON.stringify(HASHED));
writeFileSync(join(dir, "assets", "favicon.0123456789.svg"), "<svg/>");
writeFileSync(join(dir, "icons", "favicon.svg"), "<svg/>");

function handler() {
  return createHandler({
    config: {
      apiUrl: "http://api.invalid",
      mediaOrigins: ["https://media.example.com"],
      secure: false,
      fixtures: true,
      edgeSecret: null,
      portalUrl: "http://localhost:3000",
      guideUrl: "http://127.0.0.1:3001",
      mapsKey: null,
    },
    assets: loadAssets(dir),
  });
}

describe("the guide's icons (spec 036b FR-041)", () => {
  it("reads the hashed names from the build's manifest, and the fixed names without one", () => {
    expect(loadAssets(dir).icons).toEqual({
      favicon: "/assets/favicon.0123456789.svg",
      appleTouch: "/assets/apple-touch-icon.0123456789.png",
      icon192: "/assets/icon-192.0123456789.png",
      icon512: "/assets/icon-512.0123456789.png",
      maskable512: "/assets/icon-maskable-512.0123456789.png",
    });
    expect(loadAssets(join(dir, "missing")).icons).toEqual(FIXED_ICONS);
    expect(FIXED_ICONS.favicon).toBe("/icons/favicon.svg");
  });

  it("links the hashed icons in the page head and the install manifest", async () => {
    const handle = handler();
    const html = await (await handle(get(`/g/${FIXTURE_PUBLIC_ID}/es`))).text();
    expect(html).toContain(
      '<link rel="icon" href="/assets/favicon.0123456789.svg" type="image/svg+xml"/>',
    );
    expect(html).toContain(
      '<link rel="apple-touch-icon" href="/assets/apple-touch-icon.0123456789.png"/>',
    );
    expect(html).not.toContain('href="/icons/');
    const manifest = (await (await handle(get("/manifest.webmanifest"))).json()) as {
      icons: { src: string }[];
    };
    expect(manifest.icons.map((icon) => icon.src)).toEqual([
      "/assets/icon-192.0123456789.png",
      "/assets/icon-512.0123456789.png",
      "/assets/icon-maskable-512.0123456789.png",
    ]);
  });

  it("serves hashed icons for a year and the fixed names checked on every use", async () => {
    const handle = handler();
    const hashed = await handle(get("/assets/favicon.0123456789.svg"));
    expect(hashed.status).toBe(200);
    expect(hashed.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const fixed = await handle(get("/icons/favicon.svg"));
    expect(fixed.status).toBe(200);
    expect(fixed.headers.get("cache-control")).toBe("no-cache");
  });

  it("keeps hashed icons offline and sends the old names to the network", () => {
    const origin = "https://guide.example.com";
    const at = (path: string) => new URL(path, origin);
    expect(strategyFor(at("/assets/favicon.0123456789.svg"), "no-cors", "GET", origin)).toBe(
      "static",
    );
    expect(strategyFor(at("/icons/favicon.svg"), "no-cors", "GET", origin)).toBe("ignore");
  });
});
