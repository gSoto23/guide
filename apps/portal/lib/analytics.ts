/**
 * Analytics helpers for the portal (feature 010, H13 in spec 032c). Kept here instead of importing
 * values from `@guidesk/contracts` or `@guidesk/domain`, so the screen stays within the route
 * budget.
 */
export const PERIODS = ["7", "30", "90"] as const;
export type PeriodValue = (typeof PERIODS)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Filters {
  period: PeriodValue;
  /** A house's id, or "" for every house. */
  propertyId: string;
}

/** The filters in a page address; anything unknown falls back to 30 days and every house. */
export function parseFilters(search: string): Filters {
  const params = new URLSearchParams(search);
  const period = params.get("period");
  const propertyId = params.get("propertyId") ?? "";
  return {
    period: PERIODS.find((value) => value === period) ?? "30",
    propertyId: UUID.test(propertyId) ? propertyId.toLowerCase() : "",
  };
}

/** The query string for the filters, as both the page address and the API take it. */
export function filtersQuery({ period, propertyId }: Filters): string {
  const params = new URLSearchParams({ period });
  if (propertyId) params.set("propertyId", propertyId);
  return params.toString();
}

/** A share, or null when there is nothing to divide by. */
export const rate = (numerator: number, denominator: number): number | null =>
  denominator === 0 ? null : numerator / denominator;

export interface Formatters {
  number: (value: number) => string;
  /** One decimal at most: "1,7" (es), "1.7" (en). */
  decimal: (value: number) => string;
  percent: (value: number) => string;
}

export function formatters(locale: string): Formatters {
  const tag = locale === "en" ? "en-US" : "es-CR";
  const number = new Intl.NumberFormat(tag);
  const decimal = new Intl.NumberFormat(tag, { maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(tag, { style: "percent", maximumFractionDigits: 0 });
  return {
    number: (value) => number.format(value),
    decimal: (value) => decimal.format(value),
    percent: (value) => percent.format(value),
  };
}

export interface DayOpens {
  day: string;
  opens: number;
}

/** The day with the most opens (the earliest on a tie), or null when nobody opened the guide. */
export function busiestDay(days: DayOpens[]): DayOpens | null {
  let best: DayOpens | null = null;
  for (const entry of days) if (entry.opens > (best?.opens ?? 0)) best = entry;
  return best;
}

/** The chart's drawing box; the SVG scales it to the page's width. */
export const CHART = { width: 600, height: 160, top: 12, bottom: 8, side: 8 } as const;

export interface ChartPoint {
  x: number;
  y: number;
}

/**
 * The top of the y axis (spec 035 R9): an even number up to 10, then 1, 2 or 5 times a power of
 * ten, so the axis reads 0, half and the top in whole numbers.
 */
export function niceMax(max: number): number {
  if (max <= 10) return Math.max(2, Math.ceil(max / 2) * 2);
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const factor = [1, 2, 5, 10].find((step) => step * magnitude >= max) ?? 10;
  return factor * magnitude;
}

/**
 * The line's points in the chart's box (zero at the bottom, the axis top at the top), five date
 * ticks spread from the first day to the last, each with its place as a share of the width, and
 * the y ticks 0, half and the top with their place as a share of the height. When the last day is
 * `today`, it is still counting (spec 035 FR-027): `partial` says so.
 */
export function chartGeometry(
  days: DayOpens[],
  today?: string,
): {
  points: ChartPoint[];
  ticks: { day: string; at: number }[];
  yTicks: { value: number; y: number; at: number }[];
  partial: boolean;
} {
  const { width, height, top, bottom, side } = CHART;
  const max = niceMax(Math.max(0, ...days.map((entry) => entry.opens)));
  const span = width - 2 * side;
  const yOf = (value: number) => height - bottom - (value / max) * (height - top - bottom);
  const xOf = (index: number) =>
    days.length > 1 ? side + (index * span) / (days.length - 1) : width / 2;
  const points = days.map((entry, index) => ({ x: xOf(index), y: yOf(entry.opens) }));
  const indexes = [
    ...new Set([0, 1, 2, 3, 4].map((step) => Math.round((step * (days.length - 1)) / 4))),
  ];
  const ticks = days.length
    ? indexes.map((index) => ({ day: days[index]!.day, at: xOf(index) / width }))
    : [];
  const yTicks = [0, max / 2, max].map((value) => ({
    value,
    y: yOf(value),
    at: yOf(value) / height,
  }));
  return { points, ticks, yTicks, partial: today !== undefined && days.at(-1)?.day === today };
}
