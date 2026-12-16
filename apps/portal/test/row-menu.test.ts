import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import { ConfirmProvider } from "../components/confirm-dialog";
import { menuIndex, opensUp, RowMenu } from "../components/row-menu";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
    createElement("a", { href, ...rest }, children as never),
}));

/** Spec 035 R2: the «…» menu of a row or a header. */
const render = (node: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(ConfirmProvider, null, node),
    }),
  );

describe("RowMenu", () => {
  it("is a closed menu button with menu items, the danger one in red", () => {
    const html = render(
      createElement(RowMenu, {
        label: "Más acciones de Casa Azul",
        items: [
          { label: "Editar", href: "/es/edit" },
          { label: "Eliminar", danger: true, onSelect: () => undefined },
        ],
      }),
    );
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="Más acciones de Casa Azul"');
    expect(html).toMatch(/<ul[^>]*role="menu"[^>]*hidden=""/);
    expect(html).toMatch(/<a href="\/es\/edit" role="menuitem" tabindex="-1">Editar<\/a>/);
    expect(html).toContain('class="row-menu-item is-danger"');
  });

  it("shows its own text when it has one, named by that text", () => {
    const html = render(createElement(RowMenu, { label: "Más", text: "Más", items: [] }));
    expect(html).toContain(">Más</button>");
    expect(html).not.toMatch(/<button[^>]*aria-label=/);
  });
});

describe("the menu's keys and placement", () => {
  it("moves with the arrows, Home and End, wrapping at the ends", () => {
    expect(menuIndex("ArrowDown", 0, 3)).toBe(1);
    expect(menuIndex("ArrowDown", 2, 3)).toBe(0);
    expect(menuIndex("ArrowUp", 0, 3)).toBe(2);
    expect(menuIndex("Home", 2, 3)).toBe(0);
    expect(menuIndex("End", 0, 3)).toBe(2);
    expect(menuIndex("a", 0, 3)).toBeNull();
    expect(menuIndex("ArrowDown", -1, 0)).toBeNull();
  });

  it("opens downward unless it would leave the screen and fits above", () => {
    expect(opensUp({ top: 100, bottom: 140 }, 200, 800)).toBe(false);
    expect(opensUp({ top: 700, bottom: 740 }, 200, 800)).toBe(true);
    expect(opensUp({ top: 100, bottom: 140 }, 900, 800)).toBe(false);
  });
});
