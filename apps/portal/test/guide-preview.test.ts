import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { GuidePreview } from "@guidesk/contracts";
import { guestCss } from "@guidesk/guest-ui/styles";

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
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/lib/use-workspace", () => ({
  useWorkspace: () => ({ workspaceId: "w1", role: "owner", canManage: true, api: {} }),
}));

const { PreviewModes, previewHref } = await import("../components/guide/preview/preview-modes");
const { TestChat } = await import("../components/guide/preview/test-chat");
const { viewState } = await import("../components/guide/preview/guest-frame");
const { previewTarget } = await import("../lib/guide/preview-target");
const { GET: guestStylesheet } = await import("../app/[locale]/guest-ui.css/route");

/**
 * Spec 032b US2 (T015) and 032c US3 (T030): the preview's «Ver como» and languages, the guest's
 * state per view, where a click inside the guest page goes, the guest stylesheet, and the test
 * chat before and after the first publish.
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
      "Huésped durante su estadía",
      "Cualquiera con el QR de la casa",
      "Huésped que ya se fue",
      "Español",
      "Inglés",
    ]) {
      expect(html).toContain(label);
    }
    // The radios beside the phone and the select under 1024 px show the same choice.
    expect(html).toMatch(/<input type="radio"[^>]* checked="" value="stay"\/>/);
    expect(html).toMatch(/<option value="stay" selected="">Huésped durante su estadía</);
    // Changing the guest keeps the language (US2 #3).
    expect(
      previewHref(BASE, { source: "draft", view: "stay", lang: "en" }, { view: "outside" }),
    ).toBe(`${BASE}/preview?source=draft&view=outside&lang=en`);
    expect(previewHref(BASE, { source: "draft", view: "stay" }, { lang: "en" })).toBe(
      `${BASE}/preview?source=draft&view=stay&lang=en`,
    );
  });
});

describe("the guest's state per view (spec 032c R2)", () => {
  const preview = (view: string, language = "es") =>
    ({
      ...PREVIEW,
      language,
      view,
      guide: { facts: { checkInTime: "15:00", checkoutTime: "11:00" } },
    }) as unknown as GuidePreview;
  const monday = new Date(2026, 11, 14, 9, 0);

  it("puts the stay link inside a sample stay of three nights from today", () => {
    expect(viewState(preview("stay"), monday)).toEqual({
      state: "inside",
      stay: { checkIn: "lun, 14 dic, 15:00", checkout: "jue, 17 dic, 11:00" },
    });
    expect(viewState(preview("stay", "en"), monday)).toEqual({
      state: "inside",
      stay: { checkIn: "Mon, Dec 14, 15:00", checkout: "Thu, Dec 17, 11:00" },
    });
  });

  it("shows the property link and a stay that ended as the guest page does", () => {
    expect(viewState(preview("property"))).toEqual({ state: "public" });
    expect(viewState(preview("outside"))).toEqual({ state: "ended" });
  });
});

describe("clicks inside the preview's guest page (spec 032c R1)", () => {
  const block = "0b5ae0f4-7a8e-4a4e-9b55-2d4a9b6c1f10";

  it("opens a block's page and goes back home, in the link's language", () => {
    expect(previewTarget(`/g/preview/es/${block}`)).toEqual({
      kind: "section",
      language: "es",
      sectionId: block,
    });
    expect(previewTarget("/g/preview/en")).toEqual({ kind: "home", language: "en" });
  });

  it("opens Google Maps, Waze, Uber and WhatsApp in a new tab", () => {
    for (const href of [
      "https://www.google.com/maps/search/?api=1&query=9.9%2C-84.1",
      "https://waze.com/ul?ll=9.9,-84.1&navigate=yes",
      "https://m.uber.com/looking?pickup=my_location&drop[0]=x",
      "https://wa.me/50688887777",
    ]) {
      expect(previewTarget(href), href).toEqual({ kind: "external" });
    }
  });

  it("does nothing for everything else", () => {
    for (const href of [
      "/g/preview/es/extras",
      "/g/preview/es/benefits",
      "/g/preview/es/emergency",
      "/es/privacy",
      "tel:+50688887777",
      "https://www.google.com/search?q=casa",
      "https://google.evil.com/maps/x",
      "https://www.google.com.evil.com/maps/x",
      "https://maps.google.evil.com/x",
      "https://evilwaze.com/ul",
      "http://wa.me/50688887777",
      "https://example.com/menu.pdf",
      "javascript:alert(1)",
    ]) {
      expect(previewTarget(href), href).toEqual({ kind: "inert" });
    }
  });
});

describe("the guest stylesheet in the portal (spec 032c R1)", () => {
  it("serves the guide's own stylesheet as CSS, cached for a year", async () => {
    const response = guestStylesheet();
    expect(response.headers.get("content-type")).toBe("text/css; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const css = await response.text();
    expect(css).toBe(guestCss);
    expect(css).toContain(".tabbar");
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
