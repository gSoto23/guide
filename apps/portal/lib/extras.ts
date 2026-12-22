import type {
  ExtraCurrency,
  ExtraSuggestion,
  ServiceRequestAnswerReason,
} from "@guidesk/contracts";

/**
 * Extras constants for the portal (feature 008). Kept here instead of `@guidesk/contracts/values`,
 * which every route that imports a value downloads (plan Performance Budget); the type checks below
 * fail the build when the lists drift from the contracts.
 */
export const CURRENCIES = [
  "USD",
  "CRC",
  "MXN",
  "EUR",
  "COP",
  "GTQ",
] as const satisfies readonly ExtraCurrency[];

export const SUGGESTIONS = [
  "airport_pickup",
  "extra_cleaning",
  "grocery_stocking",
  "late_checkout",
] as const satisfies readonly ExtraSuggestion[];

export const ANSWER_REASONS = [
  "unavailable",
  "fully_booked",
  "too_late",
  "other",
] as const satisfies readonly ServiceRequestAnswerReason[];

/** How long ago a request arrived («hace 3 horas»), for «Por aprobar» (spec 032a FR-029). */
export function timeSince(locale: string, iso: string, now: number = Date.now()): string {
  const format = new Intl.RelativeTimeFormat(locale === "en" ? "en" : "es", { numeric: "auto" });
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 60) return format.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return format.format(-hours, "hour");
  return format.format(-Math.round(hours / 24), "day");
}

/** Spec 039: the notice a host picks from, in hours; a value saved before stays one more choice. */
export const LEAD_TIMES = [0, 2, 4, 12, 24, 48, 72] as const;

/** Spec 039: what the guest picks, as the form offers it (the turnover days are one choice). */
export type ExtraPick = "dateTime" | "date" | "turnover" | "none";

/**
 * Three or more days in a row, not every day, as one span («lunes a sábado»); null otherwise,
 * where the days are listed one by one.
 */
export function weekdaySpan(days: readonly number[]): { from: number; to: number } | null {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length < 3 || sorted.length >= 7) return null;
  const from = sorted[0]!;
  const to = sorted[sorted.length - 1]!;
  return to - from + 1 === sorted.length ? { from, to } : null;
}

/** The Costa Rica month (`YYYY-MM`) of an instant, the month «Este mes» counts it in. */
export function costaRicaMonth(iso: string): string {
  // Costa Rica keeps UTC−6 all year.
  return new Date(Date.parse(iso) - 6 * 3_600_000).toISOString().slice(0, 7);
}

const capitalized = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** A month's name, «Diciembre», with its year when it is not the current one. */
export function monthTitle(month: string, locale: string, now: number = Date.now()): string {
  const [year, number] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (number ?? 1) - 1, 1));
  const thisYear = costaRicaMonth(new Date(now).toISOString()).slice(0, 4) === String(year);
  return capitalized(
    new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
      month: "long",
      ...(thisYear ? {} : { year: "numeric" }),
      timeZone: "UTC",
    }).format(date),
  );
}

/** A requested day in full, «Jueves 24 dic» (es), «Thursday, Dec 24» (en), year when not this one. */
export function longWeekday(day: string, locale: string, now: number = Date.now()): string {
  const [year, month, date] = day.split("-").map(Number);
  const value = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1));
  const thisYear = new Date(now).getUTCFullYear() === year;
  const text = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    weekday: "long",
    day: "numeric",
    month: "short",
    ...(thisYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  })
    .format(value)
    .replace(/\.(?=,| |$)/g, "");
  // «lunes, 4 de ene de 2027» reads «Lunes 4 ene 2027», as the drawings write a day.
  return capitalized(locale === "en" ? text : text.replace(",", "").replace(/ de /g, " "));
}

/** The day of an instant in Costa Rica, «20 dic» (es), «Dec 20» (en), for «Pedido el». */
export function askedDay(iso: string, locale: string, now: number = Date.now()): string {
  const thisYear = costaRicaMonth(new Date(now).toISOString()).slice(0, 4);
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    day: "numeric",
    month: "short",
    ...(costaRicaMonth(iso).startsWith(thisYear) ? {} : { year: "numeric" }),
    timeZone: "America/Costa_Rica",
  })
    .format(new Date(iso))
    .replace(/\.(?= |$)/g, "");
}

/** Spec 039: the Extras pages keep the house filter in their address, so tabs and reloads keep it. */
export function withHouse(path: string, propertyId: string): string {
  return propertyId ? `${path}?propertyId=${encodeURIComponent(propertyId)}` : path;
}

/** Where the form goes back to: the catalog, the catalog of one house, or the house's own tab. */
export type ExtraFrom = "catalog" | "house" | "property";

/** The form's address for a new extra (maybe from a suggestion) or for one to edit. */
export function extraHref(
  locale: string,
  target: { propertyId?: string; extraId?: string; suggestion?: string; from?: ExtraFrom },
): string {
  const params = new URLSearchParams();
  if (target.propertyId) params.set("propertyId", target.propertyId);
  if (target.extraId) params.set("extraId", target.extraId);
  if (target.suggestion) params.set("suggestion", target.suggestion);
  if (target.from && target.from !== "catalog") params.set("from", target.from);
  const query = params.toString();
  return `/${locale}/extras/catalog/${target.extraId ? "edit" : "new"}${query ? `?${query}` : ""}`;
}
