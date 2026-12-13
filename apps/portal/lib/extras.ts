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

/** A price in the page language, or the "free" label (feature 008; shared with Requests). */
export function formatPrice(locale: string, price: number, currency: string, free: string) {
  if (price === 0) return free;
  return new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CR", {
    style: "currency",
    currency,
  }).format(price);
}

/** How long ago a request arrived («hace 3 horas»), for «Por aprobar» (spec 032a FR-029). */
export function timeSince(locale: string, iso: string, now: number = Date.now()): string {
  const format = new Intl.RelativeTimeFormat(locale === "en" ? "en" : "es", { numeric: "auto" });
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 60) return format.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return format.format(-hours, "hour");
  return format.format(-Math.round(hours / 24), "day");
}
