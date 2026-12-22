import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Hashed static files written by scripts/build-assets.ts (feature 004 research R3). The manifest
 * maps logical names ("guide.js", "guide.css") to their hashed paths under /assets/.
 */
export interface Assets {
  script: string;
  style: string;
  /** Feature 005: the chat's script and styles, loaded only when the guest opens it (FR-002). */
  chatScript: string;
  chatStyle: string;
  /** Spec 040 Part I: the TV page's own styles (no script) and the white logo it shows. */
  tvStyle: string;
  whiteLogo: string;
  /** Spec 036b FR-041: the icons under content-hashed names, so a new icon reaches every tab. */
  icons: Icons;
  publicDir: string;
}

export interface Icons {
  favicon: string;
  appleTouch: string;
  icon192: string;
  icon512: string;
  maskable512: string;
}

/** The icons' file names in docs/brand/icons, by the name the pages use. */
const ICON_FILES: Record<keyof Icons, string> = {
  favicon: "favicon.svg",
  appleTouch: "apple-touch-icon.png",
  icon192: "icon-192.png",
  icon512: "icon-512.png",
  maskable512: "icon-maskable-512.png",
};

/** The fixed names, kept for installed guides whose saved manifest still points at them. */
export const FIXED_ICONS = Object.fromEntries(
  Object.entries(ICON_FILES).map(([name, file]) => [name, `/icons/${file}`]),
) as unknown as Icons;

function publicDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.GUIDE_PUBLIC_DIR ?? fileURLToPath(new URL("./public/", import.meta.url));
}

export function loadAssets(dir: string = publicDir()): Assets {
  const manifestPath = join(dir, "assets-manifest.json");
  const manifest: Record<string, string> = existsSync(manifestPath)
    ? (JSON.parse(readFileSync(manifestPath, "utf8")) as Record<string, string>)
    : {};
  return {
    script: `/${manifest["guide.js"] ?? "assets/guide.js"}`,
    style: `/${manifest["guide.css"] ?? "assets/guide.css"}`,
    chatScript: `/${manifest["chat.js"] ?? "assets/chat.js"}`,
    chatStyle: `/${manifest["chat.css"] ?? "assets/chat.css"}`,
    tvStyle: `/${manifest["tv.css"] ?? "assets/tv.css"}`,
    whiteLogo: `/${manifest["logo-white.svg"] ?? "assets/logo-white.svg"}`,
    icons: Object.fromEntries(
      Object.entries(ICON_FILES).map(([name, file]) => [
        name,
        manifest[`icons/${file}`] ? `/${manifest[`icons/${file}`]}` : `/icons/${file}`,
      ]),
    ) as unknown as Icons,
    publicDir: dir,
  };
}
