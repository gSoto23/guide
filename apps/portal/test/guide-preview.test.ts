import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import en from "@guidesk/i18n/messages/en.json";
import type { GuidePreview } from "@guidesk/contracts";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    scroll: _scroll,
    replace: _replace,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    scroll?: boolean;
    replace?: boolean;
  }) => createElement("a", { href, ...rest }, children),
}));
vi.mock("@/lib/use-workspace", () => ({
  useWorkspace: () => ({ workspaceId: "w1", role: "owner", canManage: true, api: {} }),
}));

const { PreviewModes, PreviewCheckIn, previewHref } =
  await import("../components/guide/preview/preview-modes");
const { TestChat } = await import("../components/guide/preview/test-chat");
const { PreviewArticle } = await import("../components/guide/preview/preview-article");
const { previewArticleMessages } = await import("../lib/guide/preview-messages");

/**
 * Spec 032b US2 (T015): the preview's «Ver como» and languages, the check-in card per guest, and
 * the test chat before and after the first publish.
 */
function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: element,
    }),
  );
}

const BASE = "/es/properties/p1/guide";
const PREVIEW = {
  language: "es",
  languages: ["es", "en"],
} as unknown as GuidePreview;
const CHECK_IN: GuidePreview["checkIn"] = {
  method: "keybox",
  checkInTime: "15:00",
  checkoutTime: "11:00",
  codes: [{ label: "Código de caja de llaves", masked: true }],
};

describe("the preview controls (spec 032b FR-023)", () => {
  it("offers the three guests and the languages, keeping the other choices", () => {
    const html = render(
      createElement(PreviewModes, {
        base: BASE,
        source: "draft",
        view: "stay",
        lang: "en",
        preview: PREVIEW,
      }),
    );
    expect(html).toContain("Ver como");
    for (const label of [
      "Huésped con enlace de estadía",
      "Enlace de la propiedad",
      "Fuera de una estadía",
      "Español",
      "Inglés",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toMatch(/aria-current="true"[^>]*>Huésped con enlace de estadía</);
    // Changing the guest keeps the language (US2 #3).
    expect(html).toContain(`${BASE}/preview?source=draft&amp;view=outside&amp;lang=en`);
    expect(previewHref(BASE, { source: "draft", view: "stay" }, { lang: "en" })).toBe(
      `${BASE}/preview?source=draft&view=stay&lang=en`,
    );
  });
});

describe("the check-in card (spec 032b FR-024)", () => {
  it("shows the stay link's codes masked, never a value", () => {
    const html = render(createElement(PreviewCheckIn, { checkIn: CHECK_IN, view: "stay" }));
    expect(html).toContain("Código de caja de llaves");
    expect(html).toContain("••••");
    expect(html).toContain("Acceso: Caja de llaves");
  });

  it("shows only the access method for the house link and outside a stay", () => {
    const property = render(
      createElement(PreviewCheckIn, { checkIn: { ...CHECK_IN, codes: [] }, view: "property" }),
    );
    expect(property).not.toContain("••••");
    expect(property).toContain("Los códigos solo se ven con el enlace de estadía.");
    const outside = render(
      createElement(PreviewCheckIn, { checkIn: { ...CHECK_IN, codes: [] }, view: "outside" }),
    );
    expect(outside).toContain("Los códigos se muestran durante la estadía.");
  });
});

describe("the guide in the preview's language (spec 032b FR-023)", () => {
  // Staging, 2026-12-14: «Inglés» kept «Llegada» and «Esta sección aún no tiene contenido
  // revisado.» while the guest guide in English read «Arrival».
  it("labels an English preview in English inside the Spanish portal", () => {
    const preview = {
      ...PREVIEW,
      language: "en",
      propertyName: "Casa Prueba",
      view: "property",
      checkIn: { ...CHECK_IN, codes: [] },
      lockedFields: [],
      sections: [{ id: "s1", kind: "wifi", title: null, cover: null, items: [] }],
    } as unknown as GuidePreview;
    const html = render(
      createElement(NextIntlClientProvider, {
        locale: "en",
        messages: previewArticleMessages(en),
        timeZone: "America/Costa_Rica",
        children: createElement(PreviewArticle, { preview }),
      }),
    );
    expect(html).toContain('lang="en"');
    for (const label of [
      "Arrival",
      "Check-in 15:00 · Check-out 11:00",
      "Access: Lockbox",
      "Codes only show with the stay link.",
      "Wi-Fi",
      "This section has no reviewed content yet.",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain("Llegada");
  });

  it("carries the same article messages in both languages", () => {
    const keys = (value: unknown, prefix = ""): string[] =>
      typeof value === "object" && value !== null
        ? Object.entries(value).flatMap(([key, inner]) => keys(inner, `${prefix}${key}.`))
        : [prefix];
    expect(keys(previewArticleMessages(en)).sort()).toEqual(
      keys(previewArticleMessages(es)).sort(),
    );
  });
});

describe("the test chat (spec 032b FR-025, FR-026)", () => {
  it("asks to publish first and asks nothing", () => {
    const html = render(
      createElement(TestChat, {
        titleId: "chat",
        propertyId: "p1",
        language: "es",
        published: false,
      }),
    );
    expect(html).toContain("Publica la guía para probar el chat.");
    expect(html).not.toContain("<input");
  });

  it("answers from the published guide with the question field", () => {
    const html = render(
      createElement(TestChat, {
        titleId: "chat",
        propertyId: "p1",
        language: "es",
        published: true,
      }),
    );
    expect(html).toContain("Responde con la guía publicada.");
    expect(html).toContain("Escribe una pregunta de prueba");
    expect(html).toContain("No se descuentan de las respuestas del chat.");
  });
});
