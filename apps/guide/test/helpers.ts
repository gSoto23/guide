import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHandler } from "../src/handler.js";
import { FIXTURE_HOUSE_ID, FIXTURE_PUBLIC_ID } from "../src/fixtures/guide.js";
import { FIXED_ICONS } from "../src/assets.js";

export { FIXTURE_HOUSE_ID, FIXTURE_PUBLIC_ID };

/**
 * A handler over the fixture guide, with no built assets needed; `fixtures: false` sends its API
 * calls to `http://api.invalid` (for a stubbed `fetch`).
 */
export function fixtureHandler(
  overrides: {
    secure?: boolean;
    mapsKey?: string | null;
    mediaOrigins?: string[];
    fixtures?: boolean;
  } = {},
) {
  return createHandler({
    config: {
      apiUrl: "http://api.invalid",
      mediaOrigins: overrides.mediaOrigins ?? ["https://media.example.com"],
      secure: overrides.secure ?? false,
      fixtures: overrides.fixtures ?? true,
      edgeSecret: null,
      portalUrl: "http://localhost:3000",
      guideUrl: "http://127.0.0.1:3001",
      mapsKey: overrides.mapsKey ?? null,
    },
    assets: {
      script: "/assets/guide.test.js",
      style: "/assets/guide.test.css",
      chatScript: "/assets/chat.test.js",
      chatStyle: "/assets/chat.test.css",
      tvStyle: "/assets/tv.test.css",
      whiteLogo: "/assets/logo-white.test.svg",
      icons: FIXED_ICONS,
      publicDir: join(fileURLToPath(new URL(".", import.meta.url)), "fixtures-public"),
    },
  });
}

export function get(path: string, headers: Record<string, string> = {}) {
  return new Request(`http://127.0.0.1:3001${path}`, { headers });
}
