import { describe, expect, it } from "vitest";
import { REMOVED_ROUTE_REDIRECTS, removedRouteRedirects } from "../lib/redirects";

const PARAM = /:([A-Za-z]+)(\([^)]*\))?/g;
const ALLOWED_PARAMS: Record<string, string> = {
  locale: "(es|en)",
  propertyId: "([0-9a-f-]{36})",
  conversationId: "([0-9a-f-]{36})",
};

const PROPERTY = "3f6c2a1e-8b7d-4c2e-9f1a-0d5e6b7c8a91";
const OTHER = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

/** Spec 025 FR-012: removed portal paths (after the locale) and where they land. */
const FR_012: readonly [string, string][] = [
  ["/inbox", "/home"],
  ["/inbox/copilot", "/home"],
  ["/requests", "/extras"],
  [`/properties/${PROPERTY}/conversations`, `/properties/${PROPERTY}`],
  [`/properties/${PROPERTY}/conversations/${OTHER}`, `/properties/${PROPERTY}`],
  [`/properties/${PROPERTY}/assistant`, `/properties/${PROPERTY}`],
  [`/properties/${PROPERTY}/explore`, `/properties/${PROPERTY}`],
  ["/settings/explore", "/settings"],
  ["/settings/payouts", "/earnings"],
  ["/settings/integrations", "/settings"],
  ["/properties/new/duplicate", "/properties/new"],
  ["/properties/new/pms", "/properties/new"],
  [`/properties/${PROPERTY}/guide/uploads`, `/properties/${PROPERTY}/guide`],
  ["/properties/new/listing", "/properties/new"],
  // Spec 032c FR-009.
  [`/properties/${PROPERTY}/analytics`, `/analytics?propertyId=${PROPERTY}`],
  // Spec 032c FR-015.
  ["/settings/workspace", "/settings/account#espacio"],
];

/** Spec 036a FR-017: Asistente, Plan and Equipo are pages again, so nothing redirects them. */
const PAGES = ["/settings/assistant", "/settings/plan", "/settings/members"];

/** Next's source syntax, enough for these entries: `:name(pattern)` captures, the rest is literal. */
function matcher(source: string): RegExp {
  let pattern = "";
  let last = 0;
  for (const match of source.matchAll(PARAM)) {
    pattern += source.slice(last, match.index).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    pattern += `(?<${match[1]}>${(match[2] ?? "([^/]+)").slice(1, -1)})`;
    last = (match.index ?? 0) + match[0].length;
  }
  pattern += source.slice(last).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${pattern}$`);
}

/** The path a request lands on: the matching entries' destinations with their parameters filled. */
function resolve(path: string): string[] {
  const pathname = path.split("?")[0] ?? "";
  return REMOVED_ROUTE_REDIRECTS.flatMap((entry) => {
    const found = matcher(entry.source).exec(pathname);
    if (!found) return [];
    return [entry.destination.replace(PARAM, (_all, name: string) => found.groups?.[name] ?? "")];
  });
}

function params(path: string): string[] {
  return [...path.matchAll(PARAM)].map((match) => match[1] ?? "");
}

/** Spec 025 FR-012, FR-013 and AC-SEC-002: dated, same-origin redirects with fixed targets. */
describe("removed-route redirects", () => {
  const today = new Date().toISOString().slice(0, 10);

  it.each(FR_012.flatMap(([path, target]) => ["es", "en"].map((locale) => [locale, path, target])))(
    "/%s%s redirects to its listed page on this origin",
    (locale, path, target) => {
      expect(resolve(`/${locale}${path}`)).toEqual([`/${locale}${target}`]);
      expect(resolve(`/${locale}${path}?next=https://evil.example`)).toEqual([
        `/${locale}${target}`,
      ]);
    },
  );

  it.each(PAGES)("%s is a page of its own, not a redirect", (path) => {
    expect(resolve(`/es${path}`)).toEqual([]);
  });

  it("never matches another origin or an unknown locale", () => {
    expect(resolve("//evil.example")).toEqual([]);
    expect(resolve("//evil.example/es/inbox")).toEqual([]);
    expect(resolve("/fr/inbox")).toEqual([]);
    expect(resolve("/es/properties/not-an-id/conversations")).toEqual([]);
  });

  it("hands every entry to Next.js as a temporary redirect, never a permanent one", () => {
    const redirects = removedRouteRedirects();
    expect(redirects).toHaveLength(REMOVED_ROUTE_REDIRECTS.length);
    for (const [index, redirect] of redirects.entries()) {
      expect(redirect).toEqual({
        source: REMOVED_ROUTE_REDIRECTS[index]!.source,
        destination: REMOVED_ROUTE_REDIRECTS[index]!.destination,
        permanent: false,
      });
    }
  });

  it("lists each source once", () => {
    const sources = REMOVED_ROUTE_REDIRECTS.map((entry) => entry.source);
    expect(new Set(sources).size).toBe(sources.length);
  });

  it.each(REMOVED_ROUTE_REDIRECTS.map((entry) => [entry.source, entry] as const))(
    "%s is still within its end date",
    (_source, entry) => {
      expect(entry.until).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(entry.until >= today, `remove the redirect, its end date ${entry.until} passed`).toBe(
        true,
      );
    },
  );

  it.each(REMOVED_ROUTE_REDIRECTS.map((entry) => [entry.source, entry] as const))(
    "%s has a fixed same-origin destination",
    (_source, entry) => {
      expect(entry.source.startsWith("/:locale(es|en)/")).toBe(true);
      expect(entry.destination.startsWith("/:locale/")).toBe(true);
      expect(entry.destination).not.toMatch(/^\/\/|:\/\//);
      // A path, then at most the house as a query (spec 032c FR-009) or a fixed card anchor.
      expect(entry.destination).toMatch(
        /^\/:locale(\/[A-Za-z0-9:-]+)*(\?propertyId=:propertyId|#[a-z]+)?$/,
      );
      for (const match of entry.source.matchAll(PARAM)) {
        const [, name = "", pattern] = match;
        expect(Object.keys(ALLOWED_PARAMS)).toContain(name);
        expect(pattern).toBe(ALLOWED_PARAMS[name]);
      }
      for (const name of params(entry.destination)) {
        expect(params(entry.source)).toContain(name);
      }
    },
  );
});
