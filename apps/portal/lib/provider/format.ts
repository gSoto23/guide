import { formatUsd } from "@guidesk/domain";
import { wholeTimes } from "@guidesk/domain/time-text";

/**
 * Money and rates as the portals show them (spec 029 R16; spec 035 FR-025): the one colones and the
 * one dollars formatter for every page (the emails share the dollars), and percents from basis
 * points.
 */
export { formatUsd };

const tag = (locale: string) => (locale === "en" ? "en-US" : "es-CR");

/** "₡18 000" (es), "₡18,000" (en); zero is "₡0", never "-₡0" (a negated empty sum is −0). */
export function formatColones(locale: string, amount: number): string {
  return new Intl.NumberFormat(tag(locale), {
    style: "currency",
    currency: "CRC",
    // "₡" in English too, where the plain symbol would be "CRC".
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(amount === 0 ? 0 : amount);
}

/** An amount in its currency's major unit (extras prices): colones or dollars as above. */
export function formatMoney(locale: string, amount: number, currency: string): string {
  if (currency === "CRC") return formatColones(locale, amount);
  if (currency === "USD") return formatUsd(locale, Math.round(amount * 100));
  return new Intl.NumberFormat(tag(locale), { style: "currency", currency }).format(amount);
}

/** Basis points as a percent: 1000 → "10%"; 750 → "7.5%" (en), "7,5%" (es). */
export function formatPercent(locale: string, basisPoints: number): string {
  return new Intl.NumberFormat(tag(locale), { style: "percent", maximumFractionDigits: 2 }).format(
    basisPoints / 10_000,
  );
}

/** A time of day in the business's zone: "12:40 p. m." (es), "12:40 PM" (en). */
export function formatTime(locale: string, iso: string, timeZone: string): string {
  return wholeTimes(
    new Intl.DateTimeFormat(tag(locale), {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    }).format(new Date(iso)),
  );
}

/** A calendar day `YYYY-MM-DD` as "14 dic" (es), "Dec 14" (en). */
export function formatShortDay(locale: string, day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(tag(locale), { day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1)))
    .replace(/\.(?= |$)/g, "");
}

/** A calendar day `YYYY-MM-DD` with its year, as "30 nov 2026" (es), "Nov 30, 2026" (en). */
export function formatShortDate(locale: string, day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(tag(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1)))
    .replace(/\.(?= |$)/g, "");
}

/** A calendar day `YYYY-MM-DD` as "12 de diciembre" (es), "December 12" (en). */
export function formatLongDay(locale: string, day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(tag(locale), {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1)));
}

/** A month `YYYY-MM` as "diciembre de 2026" (es), "December 2026" (en). */
export function formatMonth(locale: string, month: string): string {
  const [year, number] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(tag(locale), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year ?? 1970, (number ?? 1) - 1, 1)));
}

/** A month as a title, "Diciembre de 2026" (es), "December 2026" (en): a list's or a picker's. */
export function formatMonthTitle(locale: string, month: string): string {
  const text = formatMonth(locale, month);
  return text.charAt(0).toLocaleUpperCase(tag(locale)) + text.slice(1);
}

/** A month `YYYY-MM` by its name alone, "enero" (es), "January" (en): the one a payout passes to. */
export function formatMonthName(locale: string, month: string): string {
  const [year, number] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(tag(locale), { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(year ?? 1970, (number ?? 1) - 1, 1)),
  );
}

/** A month `YYYY-MM` as a selector shows it: "Diciembre 2026" (es), "December 2026" (en). */
export function formatMonthChoice(locale: string, month: string): string {
  const name = formatMonthName(locale, month);
  return `${name.charAt(0).toLocaleUpperCase(tag(locale))}${name.slice(1)} ${month.slice(0, 4)}`;
}

/** A clock time `HH:MM` as "7:00 p. m." (es), "7:00 PM" (en). */
export function formatClock(locale: string, clock: string): string {
  const [hour, minute] = clock.split(":").map(Number);
  return wholeTimes(
    new Intl.DateTimeFormat(tag(locale), {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(1970, 0, 1, hour ?? 0, minute ?? 0))),
  );
}

function utcDay(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1));
}

/** A calendar day `YYYY-MM-DD` as its weekday and number: "jueves 24" (es), "Thursday 24" (en). */
export function formatWeekdayDay(locale: string, day: string): string {
  const weekday = new Intl.DateTimeFormat(tag(locale), { weekday: "long", timeZone: "UTC" }).format(
    utcDay(day),
  );
  return `${weekday} ${Number(day.slice(8, 10))}`;
}

/** A calendar day's short weekday, "mié" (es), "Wed" (en), for a date tile. */
export function formatWeekdayShort(locale: string, day: string): string {
  return new Intl.DateTimeFormat(tag(locale), { weekday: "short", timeZone: "UTC" })
    .format(utcDay(day))
    .replace(/\.$/, "");
}

/** How long ago, "hace 20 min" (es), "20 min. ago" (en). */
export function formatAgo(locale: string, iso: string, now: number): string {
  const minutes = Math.max(1, Math.round((now - Date.parse(iso)) / 60_000));
  const format = new Intl.RelativeTimeFormat(tag(locale), { numeric: "always", style: "short" });
  if (minutes < 60) return format.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return format.format(-hours, "hour");
  return format.format(-Math.round(hours / 24), "day");
}
