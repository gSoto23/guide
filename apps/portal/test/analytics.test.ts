import { describe, expect, it } from "vitest";
import {
  busiestDay,
  CHART,
  chartGeometry,
  niceMax,
  filtersQuery,
  formatters,
  parseFilters,
  rate,
  type DayOpens,
} from "../lib/analytics";

/** H13 Analítica helpers (spec 032c T005): tiles, the chart, and the filters in the address. */
const HOUSE = "0b5c6a3e-8f1d-4c2b-9a7e-123456789abc";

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

  it("puts one point per day, zero at the bottom and the most at the top", () => {
    const days = daysOf(7, (i) => (i === 3 ? 10 : i === 5 ? 5 : 0));
    const { points } = chartGeometry(days);
    expect(points).toHaveLength(7);
    expect(points[0]).toEqual({ x: CHART.side, y: CHART.height - CHART.bottom });
    expect(points[6]!.x).toBe(CHART.width - CHART.side);
    expect(points[3]!.y).toBe(CHART.top);
    expect(points[5]!.y).toBe((CHART.top + CHART.height - CHART.bottom) / 2);
  });

  it("rounds the y axis to whole halves, with gridlines at 0, half and the top (spec 035 R9)", () => {
    expect([0, 1, 3, 5, 10, 11, 25, 60, 101].map(niceMax)).toEqual([
      2, 2, 4, 6, 10, 20, 50, 100, 200,
    ]);
    const { yTicks } = chartGeometry(daysOf(7, (i) => i));
    expect(yTicks.map((tick) => tick.value)).toEqual([0, 3, 6]);
    expect(yTicks[0]!.y).toBe(CHART.height - CHART.bottom);
    expect(yTicks[2]!.y).toBe(CHART.top);
    expect(yTicks[1]!.at).toBeCloseTo(yTicks[1]!.y / CHART.height);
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
    expect(ticks[0]!.at).toBeCloseTo(CHART.side / CHART.width);
    expect(ticks.at(-1)!.at).toBeCloseTo(1 - CHART.side / CHART.width);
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
