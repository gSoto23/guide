import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { isPickerPath } from "../lib/csp";

/**
 * Spec 044 FR-B11: a page with the pin picker gets its Content-Security-Policy and
 * Permissions-Policy (the Maps origins, `geolocation=(self)`) only on a full page load. A client
 * navigation (`<Link>`, `router.push`) keeps the previous document's headers, so «Usar mi ubicación actual
 * actual» fails and the map loads broken. No client navigation may point to a picker page.
 */
const ROOT = join(__dirname, "..");
const DIRS = ["app", "components", "lib"];

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== "node_modules") out.push(...sources(path));
    } else if (/\.tsx?$/.test(name) && !/ \d\.tsx?$/.test(name)) {
      out.push(path);
    }
  }
  return out;
}

/** `/${locale}/properties/${id}/details?tab=x` → `/es/properties/id0/details`. */
function normalize(target: string): string {
  return target
    .replace(/\$\{locale\}/g, "es")
    .replace(/\$\{[^}]+\}/g, "id0")
    .split(/[?#]/)[0]!;
}

/** Client navigations whose target is written in place: Link and BackLink hrefs, router calls. */
const CLIENT_NAVIGATION = [
  /<(?:Link|BackLink)\b[^>]*?\bhref=\{?\s*[`"']([^`"']+)[`"']/gs,
  /\brouter\.(?:push|replace|prefetch)\(\s*[`"']([^`"']+)[`"']/g,
];

function clientTargets(text: string): string[] {
  return CLIENT_NAVIGATION.flatMap((pattern) =>
    [...text.matchAll(pattern)].map((match) => normalize(match[1]!)),
  );
}

describe("client links to the picker pages (spec 044 FR-B11)", () => {
  it("finds the targets it looks for", () => {
    expect(
      clientTargets(
        'x <Link className="a" href={`/${locale}/properties/${propertyId}/details`}>y</Link> ' +
          "router.push(`/${locale}/admin/businesses/${id}`)",
      ),
    ).toEqual(["/es/properties/id0/details", "/es/admin/businesses/id0"]);
  });

  it("has none: those pages open with a full load", () => {
    const files = DIRS.flatMap((dir) => sources(join(ROOT, dir)));
    const seen: string[] = [];
    const offenders: string[] = [];
    for (const file of files) {
      for (const target of clientTargets(readFileSync(file, "utf8"))) {
        seen.push(target);
        if (isPickerPath(target)) offenders.push(`${relative(ROOT, file)} → ${target}`);
      }
    }
    // The scan reads the portal's links: an empty result would mean a broken pattern.
    expect(seen.length).toBeGreaterThan(50);
    expect(offenders).toEqual([]);
  });
});
