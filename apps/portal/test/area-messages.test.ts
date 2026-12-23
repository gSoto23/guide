import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import en from "@guidesk/i18n/messages/en.json";
import es from "@guidesk/i18n/messages/es.json";
import { AREA_NAMESPACES, type Area } from "../lib/i18n/areas";

/**
 * Spec 042 FR-005: each area's pages send the browser only the message namespaces its client
 * components read. This walks every route file of an area through its local imports, follows
 * the client boundary ("use client" and everything it imports), and collects each
 * `useTranslations("…")` there. A namespace the area's list lacks would show the key instead of
 * the text, in Spanish and English alike (both catalogs have the same keys).
 */
const ROOT = resolve(__dirname, "..");
const ROUTES = join(ROOT, "app", "[locale]");

const AREA_FOLDERS: Record<Area, string> = {
  host: "(app)",
  admin: "(admin)",
  provider: "(provider)",
  providerAuth: "(provider-auth)",
  auth: "(auth)",
  onboarding: "(onboarding)",
  public: "(public)",
};

const SOURCE = /\.(tsx?|mts)$/;
const COPY = / \d+\.\w+$/;

function routeFiles(folder: string, deep = true): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return deep ? routeFiles(path) : [];
    return SOURCE.test(name) && !COPY.test(name) ? [path] : [];
  });
}

/**
 * An area's route files. The root layout's own files (its layout, and a not-found, error or banner
 * there) render under the root's messages, which are the public area's, so they count there: a
 * nested provider replaces its parent's messages instead of adding to them.
 */
function areaFiles(area: Area): string[] {
  const files = routeFiles(join(ROUTES, AREA_FOLDERS[area]));
  return area === "public"
    ? [...files, ...routeFiles(ROUTES, false), ...routeFiles(join(ROOT, "app"), false)]
    : files;
}

function resolveImport(from: string, specifier: string): string | null {
  const base = specifier.startsWith("@/")
    ? join(ROOT, specifier.slice(2))
    : specifier.startsWith(".")
      ? resolve(dirname(from), specifier)
      : null;
  if (!base) return null;
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
  ]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/**
 * The local files a module loads: `import … from`, `export … from`, `import "…"` and `import("…")`,
 * without type-only imports. Statements end with a semicolon (Prettier), so each is read whole.
 */
function specifiersOf(source: string): string[] {
  const found: string[] = [];
  for (const chunk of source.split(";")) {
    const lines = chunk.split("\n");
    const start = lines.findIndex((line) => /^(?:import|export)\b/.test(line));
    if (start < 0) continue;
    const statement = lines.slice(start).join(" ").trim();
    if (/^(?:import|export) type\b/.test(statement)) continue;
    const path = /\bfrom "([^"]+)"$/.exec(statement) ?? /^import "([^"]+)"$/.exec(statement);
    if (path) found.push(path[1]!);
  }
  for (const [, path] of source.matchAll(/\bimport\(\s*"([^"]+)"/g)) found.push(path!);
  return found;
}

const TRANSLATIONS = /\buseTranslations\s*\(([^)]*)\)/g;

function clientNamespaces(entries: string[]): { namespaces: Set<string>; unfixed: string[] } {
  const namespaces = new Set<string>();
  const unfixed: string[] = [];
  const seen = new Set<string>();
  const visit = (file: string, client: boolean) => {
    const source = readFileSync(file, "utf8");
    const isClient = client || /^\s*["']use client["']/.test(source);
    const key = `${isClient ? "c" : "s"}:${file}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (isClient) {
      for (const [, argument] of source.matchAll(TRANSLATIONS)) {
        const fixed = /^\s*"([^"]+)"\s*$/.exec(argument ?? "");
        if (fixed) namespaces.add(fixed[1]!);
        else unfixed.push(`${file.slice(ROOT.length)}: useTranslations(${argument})`);
      }
    }
    for (const specifier of specifiersOf(source)) {
      const target = resolveImport(file, specifier);
      if (target) visit(target, isClient);
    }
  };
  for (const entry of entries) visit(entry, false);
  // `admin.frame` is inside `admin`: a list names each part once, at its widest.
  const widest = [...namespaces].filter(
    (name) =>
      !name.split(".").some((_, i, parts) => i > 0 && namespaces.has(parts.slice(0, i).join("."))),
  );
  return { namespaces: new Set(widest), unfixed };
}

describe("each area sends only its own messages (spec 042 FR-005)", () => {
  for (const area of Object.keys(AREA_FOLDERS) as Area[]) {
    it(`lists exactly the namespaces the ${area} area's client components read`, () => {
      const { namespaces, unfixed } = clientNamespaces(areaFiles(area));
      expect(unfixed).toEqual([]);
      expect([...AREA_NAMESPACES[area]].sort()).toEqual([...namespaces].sort());
    });
  }

  it("names only namespaces both catalogs have", () => {
    for (const list of Object.values(AREA_NAMESPACES)) {
      for (const namespace of list) {
        expect(es, namespace).toHaveProperty(namespace.split("."));
        expect(en, namespace).toHaveProperty(namespace.split("."));
      }
    }
  });
});
