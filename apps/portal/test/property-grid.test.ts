import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { PlanSummary, PropertySummary } from "@guidesk/contracts";
import { PlanSummaryCard } from "../components/properties/plan-summary-card";
import { PropertyCard } from "../components/properties/property-card";
import { filterProperties, firstScreenPhotos, foldText, photoLoading } from "../lib/property-grid";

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
    expect(draft).toContain("Guía al 60\u00a0%");
    expect(draft).not.toContain("badge-neutral");
    // Spec 034a FR-010: those who manage the account see the house's plan as a pill.
    const pro = render(createElement(PropertyCard, { locale: "es", item: BASE, plan: "pro" }));
    expect(pro).toContain('<span class="badge badge-neutral">Pro</span>');
  });

  it("loads the first screen's photos at once, the first one first (spec 042 FR-013)", () => {
    const phone =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Safari/604.1";
    const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36";
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15";
    expect(firstScreenPhotos("?1", mac)).toBe(2);
    expect(firstScreenPhotos("?0", android)).toBe(4);
    expect(firstScreenPhotos(null, phone)).toBe(2);
    expect(firstScreenPhotos(null, android)).toBe(2);
    expect(firstScreenPhotos(null, mac)).toBe(4);
    expect(firstScreenPhotos(null, null)).toBe(2);

    // A long list whose first house has no photo: the next one is the first photo; past the
    // first screen, every photo waits until it nears the screen.
    const loading = Array.from({ length: 8 }, (_, index) => photoLoading(index, 1, 4));
    expect(loading).toEqual(["now", "first", "now", "now", "later", "later", "later", "later"]);
    // No photo on the first screen: none is fetched at high priority.
    expect(photoLoading(0, 7, 2)).toBe("now");
    expect(photoLoading(7, 7, 2)).toBe("later");

    const cover = { mediaId: "m1", url: "/large.webp", smallUrl: "/small.webp", alt: "" };
    const card = (photo?: "first" | "now" | "later") =>
      render(createElement(PropertyCard, { locale: "es", item: { ...BASE, cover }, photo }));
    expect(card("first")).toMatch(/<img[^>]*loading="eager"[^>]*fetchPriority="high"/);
    expect(card("now")).toMatch(/<img[^>]*loading="eager"[^>]*fetchPriority="auto"/);
    expect(card("later")).toMatch(/<img[^>]*loading="lazy"/);
    expect(card()).toMatch(/<img[^>]*loading="lazy"/);
    // A house without a photo keeps its band, wherever it is.
    const bare = render(createElement(PropertyCard, { locale: "es", item: BASE, photo: "first" }));
    expect(bare).not.toContain("<img");
    expect(bare).toContain("property-thumb-empty");
  });

  it("shows the month's total, the plan mix and the replies, linking to the plan (spec 034a)", () => {
    const summary = {
      mix: { free: 1, pro: 2, business: 1 },
      totalCents: 2000,
      aiReplies: { used: 120, limit: 450 },
      billing: { firstMonth: null },
    } as unknown as PlanSummary;
    const html = render(createElement(PlanSummaryCard, { locale: "es", summary }));
    expect(html).toContain("Plan de este mes");
    expect(html).toContain("USD\u00a020 al mes");
    // Spec 034b B6: the pilot charges nothing.
    expect(html).toContain("Durante el piloto no se cobra.");
    expect(html).toContain("2 Pro · 1 Business · 1 Free");
    expect(html).toContain("Respuestas: 120 de 450 este mes");
    expect(html).toContain('href="/es/settings/plan"');
    expect(html).toContain("Ver plan ›");
  });
});
