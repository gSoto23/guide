import type { OpenChargeView, Plan, PlanSummary } from "@guidesk/contracts";
import { wholeTimes } from "@guidesk/domain/time-text";

/**
 * Feature 011 helpers for the client. Kept out of `@guidesk/contracts/values` so routes stay within
 * the 150 KB budget (research R9).
 */

/** A moment in the member's own time zone, for example "30 nov 2026, 18:00". */
export function formatMoment(locale: string, moment: Date | string): string {
  return wholeTimes(
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(
      typeof moment === "string" ? new Date(moment) : moment,
    ),
  );
}

/** A time of day, «10:20», on the member's own clock like `formatMoment`. */
export function formatClock(locale: string, moment: Date | string): string {
  return wholeTimes(
    new Intl.DateTimeFormat(locale, { timeStyle: "short" }).format(
      typeof moment === "string" ? new Date(moment) : moment,
    ),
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

type MixPlan = "pro" | "business" | "free";

/** The plan mix for «2 Pro · 1 Business · 1 Free» (spec 034a FR-010), leaving out empty plans. */
export function mixParts(mix: Record<MixPlan, number>): { plan: MixPlan; count: number }[] {
  return (["pro", "business", "free"] as const)
    .filter((plan) => mix[plan] > 0)
    .map((plan) => ({ plan, count: mix[plan] }));
}

/** Until when replies bought today last (spec 039): 12 months, as the API keeps them. */
export function packsLastUntil(today: Date): Date {
  const until = new Date(today);
  until.setMonth(until.getMonth() + 12);
  return until;
}

/** A mail link to Guidesk with a subject naming the workspace (feature 019 FR-012). */
export function askMoreHref(email: string, subject: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}

/**
 * When Guidesk charges (spec 034b B6): nothing yet while the pilot is free, «Cobramos desde el 1 de
 * marzo» until that month comes, then each month. `today` is the Costa Rica day.
 */
export function chargingLine(
  locale: string,
  firstMonth: string | null,
  today: string,
): { key: "pilotNote" } | { key: "chargesFrom"; date: string } | { key: "chargesMonthly" } {
  if (firstMonth === null) return { key: "pilotNote" };
  if (today.slice(0, 7) >= firstMonth) return { key: "chargesMonthly" };
  return { key: "chargesFrom", date: formatRenewal(locale, `${firstMonth}-01T12:00:00Z`) };
}

/** A month whose last try failed; a charge still waiting for its answer is no problem yet. */
export function unpaidCharge(open: OpenChargeView[]): OpenChargeView | null {
  return open.find((charge) => charge.reason !== null) ?? null;
}

/** Every plan, cheapest first, as the lists show them. */
export const PLANS: readonly Plan[] = ["free", "pro", "business"];

/** Why the owner cannot put a house on this plan, before asking the API; null when they can. */
export function planRefusal(
  plan: Plan,
  summary: Pick<PlanSummary, "free" | "billing">,
): "card_required" | "plan_limit_reached" | null {
  if (plan !== "free") return summary.billing.card ? null : "card_required";
  return summary.free.used >= summary.free.limit ? "plan_limit_reached" : null;
}

/** The plans a new house can start on: Free only while one of the 2 places is left. */
export function newHousePlans(summary: Pick<PlanSummary, "free">): Plan[] {
  return summary.free.used < summary.free.limit ? [...PLANS] : ["pro", "business"];
}

/**
 * The result the gateway's return left in the address (`?card=saved`), once: it is removed so that a
 * reload or a shared address does not show it again.
 */
export function takeCardResult(
  location: Pick<Location, "pathname" | "search" | "hash">,
  history: Pick<History, "replaceState" | "state">,
): "saved" | "failed" | null {
  const query = new URLSearchParams(location.search);
  const result = query.get("card");
  if (result === null) return null;
  query.delete("card");
  const rest = query.toString();
  history.replaceState(
    history.state,
    "",
    `${location.pathname}${rest ? `?${rest}` : ""}${location.hash}`,
  );
  return result === "saved" || result === "failed" ? result : null;
}
