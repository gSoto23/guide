import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { GuideView, PropertyBenefits, PropertyMonth } from "@guidesk/contracts";
import {
  GuideStatusCard,
  PropertyMonthCard,
  TodayStayCard,
} from "../components/properties/property-summary-cards";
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

describe("the Resumen cards (spec 032a US3, T021)", () => {
  it("reads the guide's state, blocks, completion and what is missing", () => {
    const guide = {
      status: "published",
      hasUnpublishedChanges: false,
      completeness: 80,
      sections: [{}, {}, {}],
      missingTopics: [
        { topicId: "arrival.access_photo", sectionKind: "arrival", weight: 1 },
        { topicId: "arrival.directions", sectionKind: "arrival", weight: 1 },
      ],
    } as unknown as GuideView;
    const html = render(createElement(GuideStatusCard, { locale: "es", propertyId: ID, guide }));
    expect(html).toContain("Publicada");
    expect(html).toContain("3 bloques · 80 % completa");
    expect(html).toContain("Falta: Foto de la entrada, Cómo llegar");
    expect(html).toContain(`href="/es/properties/${ID}/guide"`);
    expect(html).toContain("Probar el chat de esta propiedad");
    const none = render(
      createElement(GuideStatusCard, { locale: "es", propertyId: ID, guide: null }),
    );
    expect(none).toContain("Esta casa todavía no tiene guía.");
  });

  it("shows today's stay with its channel, guests and code, or a link to the house's stays", () => {
    const benefits: PropertyBenefits = {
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
    const html = render(createElement(TodayStayCard, { locale: "es", propertyId: ID, benefits }));
    expect(html).toContain("Estadía de hoy");
    expect(html).toContain("Airbnb · 3 huéspedes");
    expect(html).toContain("LF-7Q4M-2HXP");
    expect(html).toContain('href="/es/calendar/stays/s1"');
    const empty = render(
      createElement(TodayStayCard, {
        locale: "es",
        propertyId: ID,
        benefits: { ...benefits, today: null },
      }),
    );
    expect(empty).toContain("Hoy no hay estadía.");
    expect(empty).toContain(`href="/es/calendar?propertyId=${ID}"`);
  });

  it("shows the month's counts, and the share only when it is sent", () => {
    const month: PropertyMonth = {
      month: "2026-12",
      guideOpens: 12,
      answeredQuestions: 4,
      purchases: 2,
      generatedCrc: 1500,
    };
    const props = { locale: "es", propertyId: ID, name: "Casa Colibrí" };
    const owner = render(createElement(PropertyMonthCard, { ...props, month }));
    expect(owner).toContain("Este mes en Casa Colibrí");
    expect(owner).toContain("Tu parte generada");
    const agent = render(
      createElement(PropertyMonthCard, { ...props, month: { ...month, generatedCrc: undefined } }),
    );
    expect(agent).toContain("Compras con código de Beneficios");
    expect(agent).not.toContain("Tu parte generada");
  });
});
