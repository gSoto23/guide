/**
 * Feature 011 helpers for the client. Kept out of `@guidesk/contracts/values` so routes stay within
 * the 150 KB budget (research R9).
 */

/** A moment in the member's own time zone, for example "30 nov 2026, 18:00". */
export function formatMoment(locale: string, moment: Date | string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(
    typeof moment === "string" ? new Date(moment) : moment,
  );
}

/**
 * When the month's AI replies renew, as a date only (spec 035 FR-038): «1 de enero», "January 1".
 * Read in Costa Rica time, where the month starts, whatever the member's own time zone.
 */
export function formatRenewal(locale: string, iso: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    timeZone: "America/Costa_Rica",
  }).format(new Date(iso));
}

/** Houses that still fit: Free places left, or no cap with a plan for extra houses (spec 034a). */
export function roomFor(limits: { limit: number | null; used: number }): number {
  return limits.limit === null ? Number.POSITIVE_INFINITY : Math.max(0, limits.limit - limits.used);
}

/** Whole share of a limit for a meter, capped at 100. */
export function share(used: number, limit: number | null): number {
  if (limit === null || limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

/**
 * Where the month's AI replies stand (feature 019): below 80%; at 80% or more; used up but a
 * top-up keeps the AI answering; or used up with no top-up, so the AI pauses until the 1st.
 */
export type AiState = "ok" | "warning" | "topUp" | "paused";

export function aiState(ai: { used: number; limit: number }, topUpBalance: number): AiState {
  if (ai.used >= ai.limit) return topUpBalance > 0 ? "topUp" : "paused";
  return ai.used * 100 >= ai.limit * 80 ? "warning" : "ok";
}

/** A date without the time, for example "20 nov 2027". */
export function formatDay(locale: string, moment: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(moment));
}

/**
 * USD from whole cents for «USD {amount}» (spec 034a FR-012): "5" for 500 and "4.50" for 450, in
 * the member's number format.
 */
export function usdAmount(locale: string, cents: number): string {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

type MixPlan = "pro" | "business" | "free";

/** The plan mix for «2 Pro · 1 Business · 1 Free» (spec 034a FR-010), leaving out empty plans. */
export function mixParts(mix: Record<MixPlan, number>): { plan: MixPlan; count: number }[] {
  return (["pro", "business", "free"] as const)
    .filter((plan) => mix[plan] > 0)
    .map((plan) => ({ plan, count: mix[plan] }));
}

/** A mail link to Guidesk with a subject naming the workspace (feature 019 FR-012). */
export function askMoreHref(email: string, subject: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}
