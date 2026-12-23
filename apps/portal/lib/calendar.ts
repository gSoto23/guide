import type { CalendarStay } from "@guidesk/contracts";
import { formatMonthTitle } from "./provider/format";

/**
 * Feature 018 helpers for the calendar (pure, client-side). Dates are `YYYY-MM-DD` strings in each
 * property's own calendar, so no time-zone math happens here; "today" comes from the property's
 * time zone. A stay covers its nights: from the check-in day up to the day before checkout.
 */

export interface Month {
  year: number;
  /** 1–12 */
  month: number;
}

const pad = (value: number) => String(value).padStart(2, "0");

function isoDate(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Today's date in a time zone (the device's when none is given). */
export function todayIn(timeZone?: string | null, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone ?? undefined,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function monthOf(date: string): Month {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
}

export function shiftMonth(month: Month, delta: number): Month {
  const index = month.year * 12 + (month.month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** The month's first day and the next month's first day: the calendar read's `[from, to)`. */
export function monthRange(month: Month): { from: string; to: string } {
  const next = shiftMonth(month, 1);
  return { from: isoDate(month.year, month.month, 1), to: isoDate(next.year, next.month, 1) };
}

export function daysInMonth(month: Month): string[] {
  const count = new Date(Date.UTC(month.year, month.month, 0)).getUTCDate();
  return Array.from({ length: count }, (_, index) => isoDate(month.year, month.month, index + 1));
}

/** 0 = Monday … 6 = Sunday, for the month grid. */
export function weekdayIndex(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return (day + 6) % 7;
}

/** The month bar's title in a language, as every month title of the portal: «Septiembre 2026». */
export function monthTitle(locale: string, month: Month): string {
  return formatMonthTitle(locale, `${month.year}-${pad(month.month)}`);
}

/**
 * Every month title of a year: the month bar stacks them in one slot, so the slot is as wide as
 * the longest and the arrows never move (spec 036a FR-008).
 */
export function monthTitles(locale: string, year: number): string[] {
  return Array.from({ length: 12 }, (_, index) => monthTitle(locale, { year, month: index + 1 }));
}

/** The month's Saturdays and Sundays, as day numbers, for the timeline's shaded columns. */
export function weekendDays(month: Month): number[] {
  return daysInMonth(month)
    .filter((date) => weekdayIndex(date) >= 5)
    .map((date) => Number(date.slice(8, 10)));
}

export function addDays(date: string, days: number): string {
  const time = new Date(`${date}T00:00:00Z`).getTime() + days * 86_400_000;
  return new Date(time).toISOString().slice(0, 10);
}

export interface BarSpan {
  /** 1-based first column (day of the month). */
  start: number;
  /** 1-based last column, inclusive. */
  end: number;
  /** The stay started before this month or continues after it. */
  cutStart: boolean;
  cutEnd: boolean;
}

/** Where a stay's nights fall in a month, or null when none do. */
export function barSpan(
  stay: Pick<CalendarStay, "checkInDate" | "checkoutDate">,
  month: Month,
): BarSpan | null {
  const days = daysInMonth(month);
  const first = days[0]!;
  const last = days[days.length - 1]!;
  const lastNight = addDays(stay.checkoutDate, -1);
  if (lastNight < first || stay.checkInDate > last) return null;
  const startDate = stay.checkInDate < first ? first : stay.checkInDate;
  const endDate = lastNight > last ? last : lastNight;
  return {
    start: Number(startDate.slice(8, 10)),
    end: Number(endDate.slice(8, 10)),
    cutStart: stay.checkInDate < first,
    cutEnd: lastNight > last,
  };
}

interface AgendaEntry {
  kind: "arrival" | "departure" | "inHouse";
  stay: CalendarStay;
}

export interface AgendaDay {
  date: string;
  entries: AgendaEntry[];
}

/**
 * The phone list (spec 036a FR-012): a stay shows on its arrival day and its departure day only,
 * never on the nights between; one that covers the whole month shows once, on the 1st, as «En
 * casa». Departures come before arrivals on the same day (the house empties first).
 */
export function agenda(stays: readonly CalendarStay[], month: Month): AgendaDay[] {
  const days = daysInMonth(month);
  const first = days[0]!;
  const last = days[days.length - 1]!;
  return days
    .map((date) => ({
      date,
      entries: [
        ...stays
          .filter((stay) => stay.checkoutDate === date)
          .map((stay) => ({ kind: "departure" as const, stay })),
        ...stays
          .filter((stay) => stay.checkInDate === date)
          .map((stay) => ({ kind: "arrival" as const, stay })),
        ...(date === first
          ? stays
              .filter((stay) => stay.checkInDate < first && stay.checkoutDate > last)
              .map((stay) => ({ kind: "inHouse" as const, stay }))
          : []),
      ],
    }))
    .filter((day) => day.entries.length > 0);
}

interface WeekBar {
  stay: CalendarStay;
  /** 1-based first column, Monday = 1. */
  start: number;
  /** 1-based last column, inclusive. */
  end: number;
  /** 0-based lane: two bars of one week never share a lane on the same day. */
  lane: number;
  /** The stay's nights go on before or after this week's part. */
  cutStart: boolean;
  cutEnd: boolean;
}

export interface MonthWeek {
  /** Seven days, Monday first; null outside the month. */
  days: (string | null)[];
  bars: WeekBar[];
  lanes: number;
}

/**
 * The property month grid (spec 040 item 16): the month in weeks, Monday first, and each stay's
 * nights as one continuous bar per week, in lanes. A stay that leaves on the day another arrives
 * ends the night before, so the two share a lane.
 */
export function monthWeeks(stays: readonly CalendarStay[], month: Month): MonthWeek[] {
  const days = daysInMonth(month);
  const cells: (string | null)[] = [
    ...Array.from({ length: weekdayIndex(days[0]!) }, () => null),
    ...days,
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: MonthWeek[] = [];
  for (let at = 0; at < cells.length; at += 7) {
    const week = cells.slice(at, at + 7);
    const dated = week.filter((day): day is string => day !== null);
    const first = dated[0]!;
    const last = dated[dated.length - 1]!;
    const parts = stays
      .flatMap((stay) => {
        const lastNight = addDays(stay.checkoutDate, -1);
        if (lastNight < first || stay.checkInDate > last) return [];
        const from = stay.checkInDate < first ? first : stay.checkInDate;
        const to = lastNight > last ? last : lastNight;
        return [
          {
            stay,
            start: week.indexOf(from) + 1,
            end: week.indexOf(to) + 1,
            cutStart: stay.checkInDate < first,
            cutEnd: lastNight > last,
          },
        ];
      })
      .sort((a, b) => a.start - b.start || b.end - a.end);
    const laneEnds: number[] = [];
    const bars = parts.map((part) => {
      let lane = laneEnds.findIndex((end) => end < part.start);
      if (lane === -1) lane = laneEnds.length;
      laneEnds[lane] = part.end;
      return { ...part, lane };
    });
    weeks.push({ days: week, bars, lanes: laneEnds.length });
  }
  return weeks;
}

/** Filters are kept per workspace (spec 041 FR-020): a house of one never filters another. */
const filtersKey = (workspaceId: string) => `guidesk.calendar.filters.${workspaceId}`;

/** The one key every workspace shared before spec 041, removed from the device (spec 042 FR-012). */
const OLD_FILTERS_KEY = "guidesk.calendar.filters";

export interface CalendarFilters {
  propertyId: string;
  channel: string;
  cancelled: boolean;
}

export const DEFAULT_FILTERS: CalendarFilters = { propertyId: "", channel: "", cancelled: false };

/** The member's filters for a workspace on this device (FR-006); storage may be blocked. */
export function loadFilters(workspaceId: string): CalendarFilters {
  try {
    window.localStorage.removeItem(OLD_FILTERS_KEY);
    const raw = window.localStorage.getItem(filtersKey(workspaceId));
    if (!raw) return DEFAULT_FILTERS;
    const parsed = JSON.parse(raw) as Partial<CalendarFilters>;
    return {
      propertyId: typeof parsed.propertyId === "string" ? parsed.propertyId : "",
      channel: typeof parsed.channel === "string" ? parsed.channel : "",
      cancelled: parsed.cancelled === true,
    };
  } catch {
    return DEFAULT_FILTERS;
  }
}

/** How many filters are on, for the phone's «Filtros · 2» (spec 036a FR-013). */
export function activeFilters(filters: CalendarFilters): number {
  return [filters.propertyId !== "", filters.channel !== "", filters.cancelled].filter(Boolean)
    .length;
}

export function saveFilters(workspaceId: string, filters: CalendarFilters): void {
  try {
    window.localStorage.setItem(filtersKey(workspaceId), JSON.stringify(filters));
  } catch {
    // Blocked storage: the filters reset on the next visit, which is harmless.
  }
}
