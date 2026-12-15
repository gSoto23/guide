import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { StatTile, StatTiles } from "../components/stat-tile";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
    createElement("a", { href, ...rest }, children as never),
}));

/** Spec 035 FR-023: one tile for every number summary. */
describe("StatTile", () => {
  it("shows the label, the value and the period, as one link when it opens a list", () => {
    const html = renderToStaticMarkup(
      createElement(StatTiles, {
        label: "Resumen",
        children: [
          createElement(StatTile, {
            key: "a",
            label: "Compras",
            value: "12",
            period: "últimos 30 días",
            href: "/es/admin/purchases",
          }),
          createElement(StatTile, { key: "b", label: "Comercios", value: "4" }),
        ],
      }),
    );
    expect(html).toContain('<ul class="stat-tiles" aria-label="Resumen">');
    expect(html).toContain(
      '<a href="/es/admin/purchases" class="stat-tile-body"><p class="stat-tile-label">Compras</p><p class="stat-tile-value">12</p><p class="stat-tile-period">últimos 30 días</p></a>',
    );
    expect(html).toContain(
      '<div class="stat-tile-body"><p class="stat-tile-label">Comercios</p><p class="stat-tile-value">4</p></div>',
    );
  });
});
