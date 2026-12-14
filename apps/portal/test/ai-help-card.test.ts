import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { GuideView, SectionView } from "@guidesk/contracts";

vi.mock("next/dynamic", () => ({ default: () => () => null }));

const { AiHelpCard } = await import("../components/guide/builder/ai-help-card");

/** Spec 032b US4 (T023): the card's count, its four actions and who sees it. */
function render(view: GuideView, kind: SectionView["kind"] = "house_rules"): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(AiHelpCard, {
        locale: "es",
        propertyId: "p1",
        view,
        section: { id: "s1", kind } as unknown as SectionView,
        onRedraft: async () => undefined,
        onReload: async () => undefined,
      }),
    }),
  );
}

const view = (used: number, canEdit = true) =>
  ({
    canEdit,
    aiHelp: { used, cap: 30, renewsAt: "2027-01-01T00:00:00.000Z" },
  }) as unknown as GuideView;

describe("«Ayuda con IA» (spec 032b US4)", () => {
  it("shows the month's count and the four actions", () => {
    const html = render(view(18));
    expect(html).toContain("Ayuda con IA");
    expect(html).toContain("18 de 30 este mes");
    for (const action of ["Entrevista ›", "Leer el anuncio ›", "Borrador ›", "Leer un manual ›"]) {
      expect(html).toContain(action);
    }
    expect(html).toContain("No se descuenta de las respuestas del chat.");
  });

  it("opens the interview on this block's topic", () => {
    expect(render(view(0))).toContain(
      'href="/es/properties/p1/guide/interview?section=house_rules"',
    );
  });

  it("offers no draft for a custom block, whose interview has no topic", () => {
    const html = render(view(0), "custom");
    expect(html).not.toContain("Borrador ›");
    expect(html).toContain('href="/es/properties/p1/guide/interview"');
  });

  it("is hidden from someone who only reads", () => {
    expect(render(view(0, false))).toBe("");
  });
});
