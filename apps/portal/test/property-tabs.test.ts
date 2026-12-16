import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { GuideView, PropertyBenefits, PropertyDetail } from "@guidesk/contracts";
import { GuideNotice } from "../components/properties/guide-notice";
import { PropertySummaryCards } from "../components/properties/property-summary-cards";
import type { CurrentWorkspace } from "../lib/use-workspace";
import {
  centredScroll,
  currentPropertyTab,
  hiddenEdges,
  PROPERTY_TABS,
  propertyTabHref,
} from "../lib/property-tabs";

const ID = "8f0c2a4e-1b7d-4c3e-9a51-2d6f7e8a9b0c";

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

describe("a house's tabs (spec 032a US3, T020)", () => {
  it("lists seven tabs, with Calendario on the calendar filtered to the house", () => {
    expect(PROPERTY_TABS).toEqual([
      "summary",
      "guide",
      "preview",
      "stays",
      "extras",
      "share",
      "settings",
    ]);
    expect(propertyTabHref("es", ID, "summary")).toBe(`/es/properties/${ID}`);
    expect(propertyTabHref("es", ID, "preview")).toBe(`/es/properties/${ID}/guide/preview`);
    expect(propertyTabHref("es", ID, "stays")).toBe(`/es/calendar?propertyId=${ID}`);
    expect(propertyTabHref("en", ID, "settings")).toBe(`/en/properties/${ID}/settings`);
  });

  it("marks the tab a path belongs to", () => {
    const at = (rest: string) => currentPropertyTab(`/es/properties/${ID}${rest}`, ID);
    expect(at("")).toBe("summary");
    expect(at("/details")).toBe("summary");
    expect(at("/guide")).toBe("guide");
    expect(at("/guide/sections/s1")).toBe("guide");
    expect(at("/guide/preview")).toBe("preview");
    expect(at("/extras")).toBe("extras");
    expect(at("/share/poster")).toBe("share");
    expect(at("/settings")).toBe("settings");
  });

  it("scrolls the current tab to the middle of the row, within its range (spec 035 FR-017)", () => {
    const row = { width: 358, scrollWidth: 760 };
    expect(centredScroll({ left: 0, width: 90 }, row)).toBe(0);
    expect(centredScroll({ left: 520, width: 110 }, row)).toBe(396);
    expect(centredScroll({ left: 650, width: 110 }, row)).toBe(402);
    expect(centredScroll({ left: 40, width: 90 }, { width: 900, scrollWidth: 760 })).toBe(0);
  });

  it("says which edges hide more tabs, for the fades", () => {
    expect(hiddenEdges({ scrollLeft: 0, width: 358, scrollWidth: 760 })).toBe("end");
    expect(hiddenEdges({ scrollLeft: 200, width: 358, scrollWidth: 760 })).toBe("both");
    expect(hiddenEdges({ scrollLeft: 402, width: 358, scrollWidth: 760 })).toBe("start");
    expect(hiddenEdges({ scrollLeft: 0, width: 900, scrollWidth: 900 })).toBe("none");
  });
});

describe("a house's Resumen (spec 032a US3, T021; order of 2026-12-16)", () => {
  const missingTopics = ["arrival.access_photo", "arrival.directions", "house.trash", "house.ac"];
  const notice = (
    state: Partial<NonNullable<PropertyDetail["guide"]>>,
    topics: string[] | null = [],
    canManage = true,
    /** The guide read's own flag, when it differs from the property read's. */
    guideChanged = state.hasUnpublishedChanges ?? false,
  ) =>
    render(
      createElement(GuideNotice, {
        locale: "es",
        property: {
          id: ID,
          guide: {
            status: "published",
            hasUnpublishedChanges: false,
            completeness: 100,
            ...state,
          },
        } as PropertyDetail,
        guide: topics
          ? ({
              missingTopics: topics.map((topicId) => ({ topicId })),
              hasUnpublishedChanges: guideChanged,
            } as GuideView)
          : null,
        canManage,
      }),
    );

  it("says what a published guide lacks, up to three topics", () => {
    const html = notice({ completeness: 49 }, missingTopics);
    expect(html).toContain("Tu guía está publicada, pero va al 49\u00a0%");
    expect(html).toContain("Falta: Foto de la entrada, Cómo llegar y ");
    expect(html).not.toContain(missingTopics[3]);
    expect(html).toMatch(/button-primary"[^>]*href="[^"]*\/guide">Completar la guía</);
    expect(html).not.toContain("cambios");
  });

  it("keeps both facts in one notice, and each alone", () => {
    const both = notice({ completeness: 49, hasUnpublishedChanges: true }, missingTopics);
    expect(both).toContain("pero va al 49");
    expect(both).toContain("También tienes cambios");
    const changes = notice({ hasUnpublishedChanges: true });
    expect(changes).toContain("Tienes cambios sin publicar");
    expect(changes).toContain("Revisar y publicar");
    // The guide read brings the flag up to date, so it wins over the property's.
    expect(notice({}, [], true, true)).toContain("Tienes cambios sin publicar");
    expect(notice({ hasUnpublishedChanges: true }, [], true, false)).toBe("");
    // The guide's read failed: the score alone says it is not complete.
    expect(notice({ completeness: 60 }, null)).toContain("pero va al 60");
  });

  it("has nothing to say of a complete guide, nor of one that isn't published", () => {
    expect(notice({})).toBe("");
    expect(notice({ status: "draft", completeness: 20 }, missingTopics)).toBe("");
  });

  it("only opens the guide for an invitado", () => {
    const html = notice({ completeness: 49 }, missingTopics, false);
    expect(html).toContain("Abrir la guía");
    expect(html).not.toContain("Completar la guía");
  });

  const cards = (benefits: PropertyBenefits, canManage = true) =>
    render(
      createElement(PropertySummaryCards, {
        locale: "es",
        propertyId: ID,
        workspace: { workspaceId: "w1", canManage } as CurrentWorkspace,
        benefits,
        share: null,
        published: false,
      }),
    );
  const stay: PropertyBenefits = {
    zone: { name: "Prueba Copán" },
    needsPin: false,
    needsCountry: false,
    today: {
      stayId: "s1",
      checkInDate: "2026-12-10",
      checkoutDate: "2026-12-13",
      channel: "Airbnb",
      guests: 3,
      code: "LF-7Q4M-2HXP",
    },
  };

  it("shows today's stay with its channel, guests and code, or a link to the house's stays", () => {
    const html = cards(stay);
    expect(html).toContain("Estadía de hoy");
    expect(html).toContain("Airbnb · 3 huéspedes");
    expect(html).toContain("Código de Beneficios · Prueba Copán");
    expect(html).toContain("LF-7Q4M-2HXP");
    expect(html).toContain('href="/es/calendar/stays/s1"');
    const empty = cards({ ...stay, today: null });
    expect(empty).toContain("Hoy no hay estadía.");
    expect(empty).toContain(`href="/es/calendar?propertyId=${ID}"`);
  });

  it("holds the month's place while it loads, with the share for owners and admins only", () => {
    expect(cards(stay)).toContain("tu parte generada");
    const agent = cards(stay, false);
    expect(agent).toContain("compras con Beneficios");
    expect(agent).not.toContain("tu parte generada");
  });
});
