import type { useTranslations } from "next-intl";
import type { HomeStay } from "@guidesk/contracts";
import { addDays, todayIn } from "./calendar";
import { formatLongDay, formatTime } from "./provider/format";

/** Inicio's days and its 14-day strip (spec 038 US2). Days are `YYYY-MM-DD`, each house's own. */

const DAYS = 14;

const dayOf = (day: string) => new Date(`${day}T12:00:00Z`);

const dateFormat = (locale: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" });

export const startWithCapital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** «jue 24 dic», "Thu, Dec 24". Spanish drops the comma and the dots of the short names. */
export function shortWeekday(locale: string, day: string): string {
  const text = dateFormat(locale, { weekday: "short", day: "numeric", month: "short" }).format(
    dayOf(day),
  );
  return locale.startsWith("es") ? text.replace(/[.,]/g, "") : text;
}

/** «jueves 17», "Thursday 17"; with its month when that isn't `sameMonthAs`'s. */
export function weekdayAndDay(locale: string, day: string, sameMonthAs: string): string {
  const weekday = dateFormat(locale, { weekday: "long" }).format(dayOf(day));
  return day.slice(0, 7) === sameMonthAs.slice(0, 7)
    ? `${weekday} ${Number(day.slice(8))}`
    : `${weekday} ${formatLongDay(locale, day)}`;
}

/** The page's date: «Miércoles 16 de diciembre», "Wednesday, December 16". */
export function fullDay(locale: string, day: string): string {
  const weekday = startWithCapital(dateFormat(locale, { weekday: "long" }).format(dayOf(day)));
  return `${weekday}${locale.startsWith("es") ? " " : ", "}${formatLongDay(locale, day)}`;
}

/** «dic», "Dec": the month of a day. */
export function shortMonth(locale: string, day: string): string {
  return dateFormat(locale, { month: "short" }).format(dayOf(day)).replace(/\.$/, "");
}

/** A day said from `today`: today, tomorrow, or its own name. */
export function relativeDay(day: string, today: string): "today" | "tomorrow" | "other" {
  if (day === today) return "today";
  return day === addDays(today, 1) ? "tomorrow" : "other";
}

/** When a request expires: the instant, and its house's IANA time zone. */
export interface RequestExpiry {
  at: string;
  timeZone: string;
  /** With several, every one expires in that same minute. */
  together?: boolean;
}

/** When a request expires, in its house's time zone: its day, said from today, and its time. */
export function expiryParts(
  locale: string,
  expiry: RequestExpiry,
  now: Date = new Date(),
): { day: "today" | "tomorrow" | "other"; date: string; time: string } {
  const date = todayIn(expiry.timeZone, new Date(expiry.at));
  return {
    day: relativeDay(date, todayIn(expiry.timeZone, now)),
    date: shortWeekday(locale, date),
    time: formatTime(locale, expiry.at, expiry.timeZone),
  };
}

/**
 * «Vence hoy, 6:35 p. m.», «Vence mañana, …» or «Vence el mié 23 dic, …», in the house's time
 * zone: the one rule Inicio and Extras › Pedidos say a request's expiry with (spec 039 review).
 * For several, whether they expire together or when the first one does (spec 038 FR-012).
 */
export function expiryText(
  t: ReturnType<typeof useTranslations<"home">>,
  locale: string,
  expiry: RequestExpiry,
  count = 1,
  now: Date = new Date(),
): string {
  const key = count === 1 ? "one" : expiry.together ? "together" : "first";
  return t(`expiry.${key}`, expiryParts(locale, expiry, now));
}

export interface StripDay {
  date: string;
  initial: string;
  number: number;
}

/** The 14 days from `date`, with the initial Calendario gives each weekday. */
export function stripDays(locale: string, date: string): StripDay[] {
  const weekday = dateFormat(locale, { weekday: "narrow" });
  return Array.from({ length: DAYS }, (_, index) => {
    const day = addDays(date, index);
    return { date: day, initial: weekday.format(dayOf(day)), number: Number(day.slice(8)) };
  });
}

type StripStay = HomeStay & { checkInDate: string; checkoutDate: string };

export interface StripBar {
  stay: StripStay;
  /** Half days, 1-based; `end` is the first one after the bar, as CSS grid lines are. */
  start: number;
  end: number;
  lane: number;
  /** The stay began before the first day, or leaves after the last one. */
  cutStart: boolean;
  cutEnd: boolean;
}

/**
 * A house's bars over the 14 days, from the arrival day to the departure day. On a day when one
 * guest leaves and the next arrives, each takes half. Stays that do overlap go on lanes of their
 * own, so no bar hides another.
 */
export function stripBars(stays: readonly StripStay[], date: string): StripBar[] {
  const last = addDays(date, DAYS - 1);
  const index = (day: string) =>
    Math.round((dayOf(day).getTime() - dayOf(date).getTime()) / 86_400_000);
  const shown = stays
    .filter((stay) => stay.checkoutDate >= date && stay.checkInDate <= last)
    .sort(
      (a, b) =>
        a.checkInDate.localeCompare(b.checkInDate) || a.checkoutDate.localeCompare(b.checkoutDate),
    );
  const laneEnds: number[] = [];
  return shown.map((stay) => {
    const cutStart = stay.checkInDate < date;
    const cutEnd = stay.checkoutDate > last;
    const follows = shown.some(
      (other) => other !== stay && other.checkoutDate === stay.checkInDate,
    );
    const followed = shown.some(
      (other) => other !== stay && other.checkInDate === stay.checkoutDate,
    );
    const start = cutStart ? 1 : index(stay.checkInDate) * 2 + (follows ? 2 : 1);
    const end = cutEnd ? DAYS * 2 + 1 : index(stay.checkoutDate) * 2 + (followed ? 2 : 3);
    let lane = laneEnds.findIndex((free) => free <= start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = end;
    return { stay, start, end, lane: lane + 1, cutStart, cutEnd };
  });
}
