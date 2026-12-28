import { describe, expect, it } from "vitest";
import { ADMIN_ACTIONS } from "@guidesk/domain";
import en from "@guidesk/i18n/messages/en.json";
import es from "@guidesk/i18n/messages/es.json";

/** The label at a dotted path of a catalog, or undefined. */
function labelAt(catalog: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (node, key) =>
        typeof node === "object" && node !== null
          ? (node as Record<string, unknown>)[key]
          : undefined,
      catalog,
    );
}

/**
 * A business's «Historial» names each admin action by its label, and shows the raw key for an
 * action without one, as `statement.called` did on staging (2026-12-27).
 */
describe("admin history labels", () => {
  for (const [locale, catalog] of [
    ["es", es],
    ["en", en],
  ] as const) {
    it(`label every admin action in ${locale}`, () => {
      const missing = ADMIN_ACTIONS.filter((action) => {
        const label = labelAt(catalog, `admin.businesses.history.actions.${action}`);
        return typeof label !== "string" || label.trim() === "";
      });
      expect(missing).toEqual([]);
    });
  }

  it("say a collection call in Spanish and English", () => {
    expect(labelAt(es, "admin.businesses.history.actions.statement.called")).toBe(
      "Registró una llamada de cobro",
    );
    expect(labelAt(en, "admin.businesses.history.actions.statement.called")).toBe(
      "Logged a collection call",
    );
  });
});
