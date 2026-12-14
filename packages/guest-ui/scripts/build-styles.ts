/**
 * Spec 032c R1: the guest stylesheet as a module, so the portal's preview can serve the same
 * file the guide ships. `dist/styles.js` exports the CSS text and a short content hash for the
 * stylesheet's address.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "styles", "guide.css"), "utf8");
const hash = createHash("sha256").update(css).digest("hex").slice(0, 12);
mkdirSync(join(root, "dist"), { recursive: true });
writeFileSync(
  join(root, "dist", "styles.js"),
  `export const guestCss = ${JSON.stringify(css)};\nexport const guestCssHash = ${JSON.stringify(hash)};\n`,
);
writeFileSync(
  join(root, "dist", "styles.d.ts"),
  "/** The guest stylesheet's text. */\nexport declare const guestCss: string;\n/** A short content hash of it, for cache busting. */\nexport declare const guestCssHash: string;\n",
);
