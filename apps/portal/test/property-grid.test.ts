import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { PlanSummary, PropertySummary } from "@guidesk/contracts";
import { PlanSummaryCard } from "../components/properties/plan-summary-card";
import { PropertyCard } from "../components/properties/property-card";
import { filterProperties, foldText } from "../lib/property-grid";

const BASE: PropertySummary = {
  id: "p1",
  name: "Casa Colibrí",
  setupStatus: "ready",
  missingFacts: [],
  source: "manual",
  calendarStatus: "none",
  status: "active",
  createdAt: "2026-12-01T12:00:00.000Z",
  purgeAfter: null,
  guide: { status: "published", hasUnpublishedChanges: false, completeness: 100 },
  cover: null,
  zone: "Sámara",
};
const DRAFT: PropertySummary = {
  ...BASE,
  id: "p2",
  name: "Cabina Búho",
  zone: "Zapote, San José",
  guide: { status: "draft", hasUnpublishedChanges: false, completeness: 60 },
};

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

describe("the property grid (spec 032a US2, T015)", () => {
  it("searches by name or zone, ignoring case and accents, and filters unfinished guides", () => {
    expect(foldText("Sámara BÚHO")).toBe("samara buho");
    const items = [BASE, DRAFT];
    expect(filterProperties(items, "samara", "all").map((item) => item.id)).toEqual(["p1"]);
    expect(filterProperties(items, "buho", "all").map((item) => item.id)).toEqual(["p2"]);
    expect(filterProperties(items, "san jose", "all").map((item) => item.id)).toEqual(["p2"]);
    expect(filterProperties(items, "", "unfinished").map((item) => item.id)).toEqual(["p2"]);
    expect(filterProperties(items, "samara", "unfinished")).toEqual([]);
    // A house with no guide yet has an unfinished guide.
    expect(filterProperties([{ ...BASE, guide: null }], "", "unfinished")).toHaveLength(1);
  });

  it("shows the zone and «Guía publicada» or «Guía al N %» on each card", () => {
    const published = render(createElement(PropertyCard, { locale: "es", item: BASE }));
    expect(published).toContain('href="/es/properties/p1"');
    expect(published).toContain("Sámara");
    expect(published).toContain("Guía publicada");
    const draft = render(createElement(PropertyCard, { locale: "es", item: DRAFT }));
    expect(draft).toContain("Zapote, San José");
    expect(draft).toContain("Guía al 60 %");
  });

  it("shows the plan and the replies used this month, linking to the plan page", () => {
    const summary = {
      plan: "pro",
      limits: { aiReplies: { used: 120, limit: 500 } },
    } as unknown as PlanSummary;
    const html = render(createElement(PlanSummaryCard, { locale: "es", summary }));
    expect(html).toContain("Plan Pro");
    expect(html).toContain("Respuestas: 120 de 500 este mes");
    expect(html).toContain('href="/es/settings#plan"');
  });
});
