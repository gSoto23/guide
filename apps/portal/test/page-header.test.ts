import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PageHeader } from "../components/shell/page-header";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
    createElement("a", { href, ...rest }, children as never),
}));

/** Spec 035 FR-015 and FR-016: one header, one back control. */
describe("PageHeader", () => {
  it("puts the back link above the title and the actions at the end", () => {
    const html = renderToStaticMarkup(
      createElement(PageHeader, {
        title: "Compartir",
        back: { href: "/es/properties/p1", label: "Casa Azul" },
        action: createElement("button", { type: "button" }, "Copiar"),
      }),
    );
    expect(html).toMatch(
      /<a href="\/es\/properties\/p1" class="back-link">Casa Azul<\/a><h1>Compartir<\/h1>/,
    );
    expect(html).toContain('<div class="page-header-action"><button type="button">Copiar</button>');
  });

  it("has no back link on a top page", () => {
    const html = renderToStaticMarkup(createElement(PageHeader, { title: "Inicio" }));
    expect(html).not.toContain("back-link");
  });
});
