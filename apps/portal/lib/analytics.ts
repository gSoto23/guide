/**
 * Analytics helpers for the portal (feature 010, H13 in spec 032c). Kept here instead of importing
 * values from `@guidesk/contracts` or `@guidesk/domain`, so the screen stays within the route
 * budget.
 */
export const PERIODS = ["7", "30", "90"] as const;
type PeriodValue = (typeof PERIODS)[number];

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
  // «88 %», as the rest of the portal writes it; es-CR leaves the space out.
  const percent = new Intl.NumberFormat(locale === "en" ? tag : "es", {
    style: "percent",
    maximumFractionDigits: 0,
  });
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

export interface ChartPoint {
  x: number;
  y: number;
}

/**
 * The y axis (spec 038 FR-030): zero and up to four more marks, 1, 2 or 5 times a power of ten
 * apart, the last one at or over the most opens.
 */
export function axisMarks(max: number): number[] {
  const magnitude = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, max))) - 1);
  const step = [1, 2, 5, 10, 20, 50].map((factor) => factor * magnitude).find((s) => s * 4 >= max)!;
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, index) => index * step);
}

/**
 * The line in percent of the drawing (zero at the bottom), five dates spread from the first day to
 * the last, and the y marks. When the last day is `today`, it is still counting (spec 035 FR-027):
 * `partial` says so.
 */
export function chartGeometry(
  days: DayOpens[],
  today?: string,
): {
  points: ChartPoint[];
  ticks: { day: string; x: number }[];
  yTicks: { value: number; y: number }[];
  partial: boolean;
} {
  const marks = axisMarks(Math.max(0, ...days.map((entry) => entry.opens)));
  const last = days.length - 1;
  const xOf = (index: number) => (last > 0 ? (index / last) * 100 : 50);
  const yOf = (value: number) => 100 - (value / marks.at(-1)!) * 100;
  return {
    points: days.map((entry, index) => ({ x: xOf(index), y: yOf(entry.opens) })),
    ticks: [...new Set([0, 1, 2, 3, 4].map((step) => Math.round((step * last) / 4)))]
      .filter((index) => index >= 0)
      .map((index) => ({ day: days[index]!.day, x: xOf(index) })),
    yTicks: marks.map((value) => ({ value, y: yOf(value) })),
    partial: today !== undefined && days.at(-1)?.day === today,
  };
}
