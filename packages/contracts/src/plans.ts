import { z } from "zod";
import type { PlanBilling } from "./billing.js";

/**
 * The account's plans (spec 034a contracts/plans-api.md; feature 011): each house's plan and
 * price, the month's total, the Free houses, the reply cap with its use, the top-ups, and how to
 * ask Guidesk for a change; spec 034b adds the card, the estimate and what is unpaid. Amounts are
 * integer USD cents.
 */
export const PLAN_VALUES = ["free", "pro", "business"] as const;
export type Plan = (typeof PLAN_VALUES)[number];
export const PAID_PLAN_VALUES = ["pro", "business"] as const;
export type PaidPlan = (typeof PAID_PLAN_VALUES)[number];
/** `payment_failed`: a month is unpaid after its last retry, so the cap is Free's (034b FR-020). */
export type PlanLimitSource = "plan" | "custom" | "payment_failed";

/** `GET plan` takes no query parameters. */
export const planQuerySchema = z.object({}).strict();

export interface PlanProperty {
  id: string;
  name: string;
  plan: Plan;
  priceCents: number;
  /** Spec 039: the house's cover photo for the list (signed URLs, valid for 15 minutes). */
  cover: { url: string; smallUrl: string | null } | null;
}

export interface PlanSummary {
  workspaceId: string;
  /** When plans, prices or the cap last changed; null when never. */
  changedAt: string | null;
  /** Active houses, oldest first. */
  properties: PlanProperty[];
  mix: { free: number; pro: number; business: number };
  /** The account's prices per house per month; `volume` when staff set either. */
  prices: { proCents: number; businessCents: number; volume: boolean };
  /** What the active houses cost a month. */
  totalCents: number;
  /** Free houses: at most 2 active per account. */
  free: { used: number; limit: number };
  /** The plan of houses added after the Free ones; null when none can be added. */
  extraPropertyPlan: PaidPlan | null;
  aiReplies: {
    limit: number;
    used: number;
    source: PlanLimitSource;
    monthStart: string;
    resetsAt: string;
  };
  /**
   * Feature 019: AI reply top-ups used after the month's allowance. `items` are the unexpired ones
   * with replies left, oldest first (at most 20); `balance` is their sum. Notes are never returned.
   */
  topUps: {
    balance: number;
    items: PlanTopUp[];
  };
  /** Spec 039: the monthly AI replies each plan gives, for the price list. */
  planReplies: { freeBase: number; pro: number; business: number };
  /**
   * Spec 039: the pack of AI replies the owner may buy, and how many one purchase takes. `available`
   * is false where the gateway can't sell them yet: only the simulated one does, so never in
   * production until real billing starts.
   */
  packs: { replies: number; priceCents: number; maxPerPurchase: number; available: boolean };
  billing: PlanBilling;
  /** Where to ask for a change; null when Guidesk configured none. */
  contactEmail: string | null;
}

export interface PlanTopUp {
  id: string;
  granted: number;
  remaining: number;
  addedAt: string;
  expiresAt: string;
}
