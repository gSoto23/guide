import { zonedTimeToInstant } from "../guest/window.js";
import { COSTA_RICA_TIME_ZONE, costaRicaDate } from "../money/business-days.js";
import { nextMonthOf } from "../money/statement-lines.js";

/**
 * Plans per property (spec 034a; business model §2.1, founder decision of 2026-12-08). Each house
 * has a plan; an account can mix them. Plans differ only in houses and AI replies: Free holds up to
 * 2 houses per account and gives the account 50 replies a month; Pro and Business add 100 and 200
 * replies per house. Replies pool across the account. Amounts are integer USD cents.
 */
export const PLANS = ["free", "pro", "business"] as const;
export type Plan = (typeof PLANS)[number];

/** The plans a house can take after the account's Free houses (set by staff in A7). */
export const PAID_PLANS = ["pro", "business"] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];

export function isPlan(value: unknown): value is Plan {
  return typeof value === "string" && (PLANS as readonly string[]).includes(value);
}

export function isPaidPlan(value: unknown): value is PaidPlan {
  return typeof value === "string" && (PAID_PLANS as readonly string[]).includes(value);
}

/** Active Free houses an account may hold (FR-002). */
export const FREE_PROPERTY_LIMIT = 2;

/** Monthly AI replies: once per account with a Free house, and per Pro or Business house. */
export const PLAN_REPLIES = { freeBase: 50, pro: 100, business: 200 } as const;

/** List prices per house per month, in USD cents (FR-012). */
export const LIST_PRICE_CENTS: Record<Plan, number> = { free: 0, pro: 500, business: 1000 };

/**
 * A pack of AI replies the owner buys (spec 039; founder 2026-12-21, provisional until the real
 * cost per reply is measured): 100 replies for USD 10, used after the month's own and kept for 12
 * months like a top-up. One purchase takes from 1 to `REPLY_PACKS_PER_PURCHASE` packs.
 */
export const REPLY_PACK = { replies: 100, priceCents: 1_000 } as const;
export const REPLY_PACKS_PER_PURCHASE = 10;

/** The highest volume price staff may set, per house per month (USD 1,000). */
export const MAX_PRICE_CENTS = 100_000;

/** Active houses per plan. */
export interface PlanMix {
  free: number;
  pro: number;
  business: number;
}

export const EMPTY_MIX: PlanMix = { free: 0, pro: 0, business: 0 };

export function activeHouses(mix: PlanMix): number {
  return mix.free + mix.pro + mix.business;
}

export type ReplyCapSource = "plan" | "custom" | "payment_failed";

/**
 * The account's monthly reply cap (FR-006): the custom cap staff set, or 50 with a Free house plus
 * 100 per Pro house and 200 per Business house. An account with no active house is a Free account,
 * so it has the 50 too: a new account is never at its cap. While a month stays unpaid after its last
 * retry, every house counts as Free: 50, whatever custom cap staff set (spec 034b FR-020).
 */
export function replyCap(
  mix: PlanMix,
  custom: number | null,
  paymentFailed: boolean,
): { limit: number; source: ReplyCapSource } {
  if (paymentFailed) return { limit: PLAN_REPLIES.freeBase, source: "payment_failed" };
  if (custom !== null) return { limit: custom, source: "custom" };
  const base = mix.free > 0 || activeHouses(mix) === 0 ? PLAN_REPLIES.freeBase : 0;
  return {
    limit: base + mix.pro * PLAN_REPLIES.pro + mix.business * PLAN_REPLIES.business,
    source: "plan",
  };
}

/** The account's prices per house per month: its volume prices, or the list prices. */
export interface PlanPrices {
  proCents: number;
  businessCents: number;
  /** True when staff set either price. */
  volume: boolean;
}

export function planPrices(volume: {
  proCents: number | null;
  businessCents: number | null;
}): PlanPrices {
  return {
    proCents: volume.proCents ?? LIST_PRICE_CENTS.pro,
    businessCents: volume.businessCents ?? LIST_PRICE_CENTS.business,
    volume: volume.proCents !== null || volume.businessCents !== null,
  };
}

export function priceCents(plan: Plan, prices: PlanPrices): number {
  if (plan === "pro") return prices.proCents;
  if (plan === "business") return prices.businessCents;
  return 0;
}

/** What the account's active houses cost a month at its prices. */
export function monthlyTotalCents(mix: PlanMix, prices: PlanPrices): number {
  return mix.pro * prices.proCents + mix.business * prices.businessCents;
}

/**
 * The plan of the next new house (FR-003): Free while the account has room for Free houses, then
 * the plan staff set for extra houses, or null when none can be added.
 */
export function newPropertyPlan(freeActive: number, extraPlan: PaidPlan | null): Plan | null {
  if (freeActive < FREE_PROPERTY_LIMIT) return "free";
  return extraPlan;
}

/** How many new houses fit: unlimited with a plan for extra houses, else the Free room left. */
export function newPropertyRoom(freeActive: number, extraPlan: PaidPlan | null): number {
  if (extraPlan !== null) return Number.POSITIVE_INFINITY;
  return Math.max(0, FREE_PROPERTY_LIMIT - freeActive);
}

/** The plans of `count` new houses in order, as far as they fit (an import takes what fits). */
export function newPropertyPlans(
  freeActive: number,
  extraPlan: PaidPlan | null,
  count: number,
): Plan[] {
  const plans: Plan[] = [];
  let free = freeActive;
  for (let index = 0; index < count; index += 1) {
    const plan = newPropertyPlan(free, extraPlan);
    if (plan === null) break;
    if (plan === "free") free += 1;
    plans.push(plan);
  }
  return plans;
}

/**
 * The house count that sizes the derived daily limits (extractions, guide AI requests, media
 * storage; spec 011 FR-005): an account with only Free houses is sized for its 2; any other by its
 * active houses plus 2 (room for the next ones). Never below 2.
 */
export function limitBasis(mix: PlanMix): number {
  if (mix.pro + mix.business === 0) return FREE_PROPERTY_LIMIT;
  return Math.max(FREE_PROPERTY_LIMIT, activeHouses(mix) + 2);
}

/**
 * The month of AI replies around `now` (spec 035 FR-037): the Costa Rica calendar month, from the
 * 1st at 00:00 in Costa Rica (06:00 UTC) to the next month's 1st (the renewal). `firstDay` is the
 * 1st as `YYYY-MM-DD`, the first `chat_usage_daily.day` and the `ai_help_usage.month` of the month.
 */
export function monthBounds(now: Date): { start: Date; resetsAt: Date; firstDay: string } {
  const month = costaRicaDate(now).slice(0, 7);
  const firstDay = `${month}-01`;
  return {
    start: zonedTimeToInstant(firstDay, "00:00", COSTA_RICA_TIME_ZONE),
    resetsAt: zonedTimeToInstant(`${nextMonthOf(month)}-01`, "00:00", COSTA_RICA_TIME_ZONE),
    firstDay,
  };
}

/** Warning thresholds for the month's AI replies (spec 011 FR-009, FR-015). */
export const AI_USAGE_THRESHOLDS = [80, 100] as const;
export type AiUsageThreshold = (typeof AI_USAGE_THRESHOLDS)[number];

/** The highest threshold reached, or null below 80%. */
export function aiUsageThreshold(used: number, limit: number): AiUsageThreshold | null {
  if (limit <= 0 || used >= limit) return 100;
  return used * 100 >= limit * 80 ? 80 : null;
}

/**
 * Dollars from whole cents: «USD 85» for whole amounts, «USD 8,23» (es) or «USD 8.23» (en). The
 * space does not break, so an amount never splits over two lines. Zero is «USD 0», never «USD -0».
 */
export function formatUsd(locale: string, cents: number): string {
  const amount = new Intl.NumberFormat(locale === "en" ? "en-US" : "es-CR", {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents === 0 ? 0 : cents / 100);
  return `USD\u00a0${amount}`;
}
