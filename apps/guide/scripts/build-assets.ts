/**
 * Builds the guest app's static files (feature 004 research R3): the browser script and service
 * worker with esbuild, the stylesheet, and the icons, with content hashes for long caching.
 * Writes dist/public/assets-manifest.json for the server.
 */
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist", "public");
const repo = join(root, "..", "..");

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "assets"), { recursive: true });
mkdirSync(join(out, "icons"), { recursive: true });

const hash = (content: Buffer | string) =>
  createHash("sha256").update(content).digest("hex").slice(0, 10);

async function bundle(entry: string): Promise<string> {
  const result = await build({
    entryPoints: [join(root, entry)],
    bundle: true,
    minify: true,
    format: "iife",
    target: ["es2020", "safari15"],
    write: false,
    legalComments: "none",
  });
  return result.outputFiles[0]!.text;
}

const manifest: Record<string, string> = {};

const script = await bundle("src/client/guide.ts");
manifest["guide.js"] = `assets/guide.${hash(script)}.js`;
writeFileSync(join(out, manifest["guide.js"]), script);

// Spec 032c R1: the guest stylesheet lives with the guest page's parts, which the portal shares.
const css = readFileSync(fileURLToPath(import.meta.resolve("@guidesk/guest-ui/guide.css")), "utf8");
const minified = (
  await build({
    stdin: { contents: css, loader: "css" },
    minify: true,
    write: false,
    loader: { ".css": "css" },
  })
).outputFiles[0]!.text;
manifest["guide.css"] = `assets/guide.${hash(minified)}.css`;
writeFileSync(join(out, manifest["guide.css"]), minified);

// Feature 005: the chat's script and styles, loaded on the first tap of Ask (FR-002).
const chatScript = await bundle("src/client/chat.ts");
manifest["chat.js"] = `assets/chat.${hash(chatScript)}.js`;
writeFileSync(join(out, manifest["chat.js"]), chatScript);
const chatCss = (
  await build({
    stdin: { contents: readFileSync(join(root, "styles", "chat.css"), "utf8"), loader: "css" },
    minify: true,
    write: false,
  })
).outputFiles[0]!.text;
manifest["chat.css"] = `assets/chat.${hash(chatCss)}.css`;
writeFileSync(join(out, manifest["chat.css"]), chatCss);

// Spec 040 Part I: the TV page's styles and the white logo it shows over the photo.
const tvCss = (
  await build({
    stdin: { contents: readFileSync(join(root, "styles", "tv.css"), "utf8"), loader: "css" },
    minify: true,
    write: false,
  })
).outputFiles[0]!.text;
manifest["tv.css"] = `assets/tv.${hash(tvCss)}.css`;
writeFileSync(join(out, manifest["tv.css"]), tvCss);
const whiteLogo = readFileSync(join(repo, "docs", "brand", "logo", "guidesk-logo-mono-white.svg"));
manifest["logo-white.svg"] = `assets/logo-white.${hash(whiteLogo)}.svg`;
writeFileSync(join(out, manifest["logo-white.svg"]), whiteLogo);

// The service worker keeps a stable path (/sw.js); browsers check it for updates on every visit.
writeFileSync(join(out, "sw.js"), await bundle("src/client/sw.ts"));

// Spec 036b FR-041: each icon under a content-hashed name, which pages and the manifest link, so
// a changed icon gets a new address that no browser or saved copy has. The fixed names stay for
// installed guides whose saved manifest points at them.
for (const icon of [
  "favicon.svg",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png",
  "apple-touch-icon.png",
]) {
  const source = join(repo, "docs", "brand", "icons", icon);
  copyFileSync(source, join(out, "icons", icon));
  const dot = icon.lastIndexOf(".");
  manifest[`icons/${icon}`] =
    `assets/${icon.slice(0, dot)}.${hash(readFileSync(source))}${icon.slice(dot)}`;
  copyFileSync(source, join(out, manifest[`icons/${icon}`]!));
}

writeFileSync(join(out, "assets-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.warn(`Guest assets: ${Object.values(manifest).join(", ")}, sw.js`);
