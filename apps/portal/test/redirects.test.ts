import { describe, expect, it } from "vitest";
import { REMOVED_ROUTE_REDIRECTS } from "../lib/redirects";

const PARAM = /:([A-Za-z]+)(\([^)]*\))?/g;
const ALLOWED_PARAMS: Record<string, string> = {
  locale: "(es|en)",
  propertyId: "([0-9a-f-]{36})",
  blockId: "([0-9a-f-]{36})",
};

function params(path: string): string[] {
  return [...path.matchAll(PARAM)].map((match) => match[1] ?? "");
}

/** Spec 025 FR-012, FR-013 and AC-SEC-002: dated, same-origin redirects with fixed targets. */
describe("removed-route redirects", () => {
  const today = new Date().toISOString().slice(0, 10);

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
      expect(entry.destination).not.toMatch(/^\/\/|:\/\/|\?|#/);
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
