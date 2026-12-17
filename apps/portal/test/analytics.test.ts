import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import type { AnalyticsSummary } from "@guidesk/contracts";
import es from "@guidesk/i18n/messages/es.json";
import {
  AnalyticsTiles,
  ExtrasCard,
  NetworkCard,
  TopicsCard,
} from "../components/analytics/analytics-cards";
import { DailyLineChart } from "../components/analytics/daily-line-chart";
import {
  axisMarks,
  busiestDay,
  chartGeometry,
  filtersQuery,
  formatters,
  parseFilters,
  rate,
  type DayOpens,
} from "../lib/analytics";

/** H13 Analítica (spec 032c T005; spec 038 US4): tiles, the chart, the cards and the filters. */
const HOUSE = "0b5c6a3e-8f1d-4c2b-9a7e-123456789abc";

function render(element: ReactElement): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: element,
    }),
  ).replaceAll("\u00a0", " ");
}

function daysOf(count: number, opens: (index: number) => number = () => 0): DayOpens[] {
  return Array.from({ length: count }, (_, index) => ({
    day: new Date(Date.UTC(2026, 10, 1 + index)).toISOString().slice(0, 10),
    opens: opens(index),
  }));
}

describe("tiles", () => {
  it("divides opens by stays, with no value when there are no stays", () => {
    expect(rate(7, 4)).toBe(1.75);
    expect(rate(3, 0)).toBeNull();
    expect(formatters("es").decimal(1.75)).toBe("1,8");
    expect(formatters("en").decimal(1.7)).toBe("1.7");
  });

  it("shows the answered share as a whole percent", () => {
    expect(formatters("es").percent(rate(4, 7)!)).toMatch(/^57\s?%$/);
    expect(formatters("en").percent(rate(4, 7)!)).toBe("57%");
  });
});

describe("the chart", () => {
  it("names the busiest day, the earliest on a tie, and none without opens", () => {
    expect(busiestDay(daysOf(5, (i) => [1, 4, 2, 4, 0][i]!))).toEqual({
      day: "2026-11-02",
      opens: 4,
    });
    expect(busiestDay(daysOf(7))).toBeNull();
  });

  it("puts one point per day, zero at the bottom and the top mark at the top", () => {
    const { points } = chartGeometry(daysOf(7, (i) => (i === 3 ? 10 : i === 5 ? 5 : 0)));
    expect(points).toHaveLength(7);
    expect(points[0]).toEqual({ x: 0, y: 100 });
    expect(points[6]!.x).toBe(100);
    expect(points[3]).toEqual({ x: 50, y: 0 });
    expect(points[5]!.y).toBe(50);
  });

  it("marks the y axis in round steps, up to four over zero (spec 038 FR-030)", () => {
    expect([0, 1, 3, 5, 10, 54, 90, 101, 1113].map(axisMarks)).toEqual([
      [0, 1],
      [0, 1],
      [0, 1, 2, 3],
      [0, 2, 4, 6],
      [0, 5, 10],
      [0, 20, 40, 60],
      [0, 50, 100],
      [0, 50, 100, 150],
      [0, 500, 1000, 1500],
    ]);
    const { yTicks } = chartGeometry(daysOf(7, (i) => i));
    expect(yTicks[0]).toEqual({ value: 0, y: 100 });
    expect(yTicks.at(-1)).toEqual({ value: 6, y: 0 });
  });

  it("marks the last day as partial only when it is today", () => {
    const days = daysOf(7);
    expect(chartGeometry(days, days.at(-1)!.day).partial).toBe(true);
    expect(chartGeometry(days, "2030-01-01").partial).toBe(false);
    expect(chartGeometry(days).partial).toBe(false);
  });

  it.each([
    [7, ["2026-11-01", "2026-11-03", "2026-11-04", "2026-11-06", "2026-11-07"]],
    [30, ["2026-11-01", "2026-11-08", "2026-11-16", "2026-11-23", "2026-11-30"]],
    [90, ["2026-11-01", "2026-11-23", "2026-12-16", "2027-01-07", "2027-01-29"]],
  ])("labels %i days with five dates from the first to the last", (count, labels) => {
    const { ticks } = chartGeometry(daysOf(count));
    expect(ticks.map((tick) => tick.day)).toEqual(labels);
    expect([ticks[0]!.x, ticks.at(-1)!.x]).toEqual([0, 100]);
  });

  it("names the busiest day, draws today dashed and gives each day to the keyboard", () => {
    const html = render(
      createElement(DailyLineChart, {
        locale: "es",
        days: daysOf(30, (i) => (i === 10 ? 54 : 20)),
        format: formatters("es"),
      }),
    );
    expect(html).toContain("54 · mié 11 nov</span>");
    expect(html).toMatch(/role="slider" tabindex="0"/);
    expect(html).toContain('aria-valuetext="11 de noviembre: 54 aperturas"');
    expect(html).toContain("Ver como tabla");
    expect(html).not.toContain("<circle");
    expect(html).not.toContain("line-chart-partial");
  });

  it("says so when nobody opened the guide", () => {
    const html = render(
      createElement(DailyLineChart, { locale: "es", days: daysOf(7), format: formatters("es") }),
    );
    expect(html).toContain("Nadie abrió la guía en este periodo.");
    expect(html).not.toContain("<svg");
  });
});

const SUMMARY: AnalyticsSummary = {
  period: { days: 30, timeZones: ["America/Costa_Rica"], utcFallback: false },
  scope: { kind: "workspace" },
  guideValue: {
    stays: 17,
    staysOpened: 15,
    stayOpens: 661,
    questions: 297,
    answered: 219,
    unanswered: 14,
  },
  opensByDay: daysOf(30, (i) => (i === 0 ? 40 : 37)),
  network: { purchases: 4, salesCrc: 89_500, savedCrc: 8_950, earningsCrc: 4_475 },
  topBusinesses: [{ businessId: "b1", name: "Soda La Ceiba", purchases: 1 }],
  topics: (
    [
      "wifi",
      "checkout",
      "arrival",
      "appliances",
      "other",
      "amenities",
      "local_recommendations",
      "parking",
      "house_rules",
      "emergency",
    ] as const
  ).map((topic, index) => ({ topic, count: 55 - index })),
  requests: {
    made: 9,
    byStatus: [
      { status: "confirmed", count: 4 },
      { status: "declined", count: 1 },
    ],
    staysWithRequest: 9,
  },
};
const format = formatters("es");

describe("Analítica's cards (spec 038 US4)", () => {
  const tiles = (data: AnalyticsSummary) =>
    render(
      createElement(AnalyticsTiles, { locale: "es", data, format, questionsHref: "/es/questions" }),
    );

  it("shows the four numbers with their context", () => {
    const html = tiles(SUMMARY);
    expect(html.match(/<li class="stat-tile">/g)).toHaveLength(4);
    expect(html).toMatch(/stat-tile-value">1[\s.]?113</);
    expect(html).toContain("37 al día en promedio");
    expect(html).toMatch(/stat-tile-value">88\s?%</);
    expect(html).toContain("15 de 17 · 38,9 veces por reserva");
    expect(html).toContain('219 de 297 · <a href="/es/questions">14 sin respuesta</a>');
    expect(html).toContain("Tus ganancias");
    expect(html).toContain("4 compras en la red");
  });

  it("gives whoever can't see earnings the purchases instead", () => {
    const { earningsCrc: _earnings, ...network } = SUMMARY.network;
    const html = tiles({ ...SUMMARY, network });
    expect(html).not.toContain("ganancias");
    expect(html).toContain("Compras en la red");
    expect(html).toMatch(/₡89[\s.]?500 en ventas/);
  });

  it("says why a share has no value, and links to nothing when every question was answered", () => {
    const html = tiles({
      ...SUMMARY,
      guideValue: {
        stays: 0,
        staysOpened: 0,
        stayOpens: 0,
        questions: 0,
        answered: 0,
        unanswered: 0,
      },
    });
    expect(html).toContain("Sin estadías en este periodo");
    expect(html).toContain("Sin preguntas en este periodo");
    expect(html).not.toContain("<a ");
  });

  it("folds the topics after eight, and after four on a phone", () => {
    const topics = (count: number) =>
      render(createElement(TopicsCard, { topics: SUMMARY.topics.slice(0, count), format }));
    expect(topics(10)).toContain("Ver los 10 temas");
    expect(topics(10).match(/class="bar-row"/g)).toHaveLength(10);
    expect(topics(8)).toContain("analytics-topics-phone");
    expect(topics(4)).not.toContain("aria-expanded");
    expect(topics(0)).toContain("Nadie preguntó nada en este periodo.");
  });

  it("shows the network and the extras, or that there is nothing yet", () => {
    const network = (data: AnalyticsSummary) =>
      render(createElement(NetworkCard, { locale: "es", data, format }));
    const extras = (data: AnalyticsSummary) =>
      render(createElement(ExtrasCard, { locale: "es", data, format }));
    expect(network(SUMMARY)).toContain("Donde más compran");
    expect(network(SUMMARY)).toContain("1 compra");
    expect(
      network({
        ...SUMMARY,
        network: { purchases: 0, salesCrc: 0, savedCrc: 0 },
        topBusinesses: [],
      }),
    ).toContain("Todavía no hay compras");
    expect(extras(SUMMARY)).toMatch(/60\s?%/);
    expect(extras(SUMMARY)).toContain('badge-success">4 confirmados<');
    expect(extras(SUMMARY)).toContain('badge-neutral">1 rechazado<');
    expect(extras(SUMMARY)).toContain('href="/es/extras"');
    expect(
      extras({ ...SUMMARY, requests: { made: 0, byStatus: [], staysWithRequest: 0 } }),
    ).toContain("Ningún pedido en este periodo.");
  });
});

describe("filters in the address", () => {
  it("reads the period and the house, and writes them back", () => {
    const filters = parseFilters(`?period=7&propertyId=${HOUSE.toUpperCase()}`);
    expect(filters).toEqual({ period: "7", propertyId: HOUSE });
    expect(filtersQuery(filters)).toBe(`period=7&propertyId=${HOUSE}`);
    expect(filtersQuery({ period: "90", propertyId: "" })).toBe("period=90");
  });

  it("falls back to 30 days and every house for anything else", () => {
    for (const search of ["", "?period=14", "?period=30&propertyId=abc", "?propertyId=1%27or"]) {
      expect(parseFilters(search), search).toEqual({ period: "30", propertyId: "" });
    }
  });
});
