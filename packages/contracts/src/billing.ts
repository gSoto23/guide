import { z } from "zod";
import { PLAN_VALUES, type Plan } from "./plans.js";

/**
 * Card billing for plans (spec 034b, contracts/billing-api.md): the account's card, the owner's plan
 * changes and the month's charges. Amounts are integer USD cents; months are `YYYY-MM` and days are
 * Costa Rica days.
 */
export const startCardSaveSchema = z.object({ locale: z.enum(["es", "en"]) }).strict();
export type StartCardSaveBody = z.infer<typeof startCardSaveSchema>;

/** The gateway's page, where the owner types the card. */
export interface CardSaveStart {
  url: string;
}

export const setPropertyPlanSchema = z.object({ plan: z.enum(PLAN_VALUES) }).strict();
export interface SetPropertyPlanBody {
  plan: Plan;
}

/**
 * Spec 039: the owner buys packs of AI replies (1 to 10 at a time; the domain's
 * `REPLY_PACKS_PER_PURCHASE`). The answer is the account's new summary.
 */
export const buyReplyPacksSchema = z.object({ packs: z.int().min(1).max(10) }).strict();
export interface BuyReplyPacksBody {
  packs: number;
}

export interface PlanCardView {
  brand: string;
  last4: string;
  expiresMonth: string | null;
}

/** Why a month is unpaid: the card was declined, or there was none. */
export type UnpaidReason = "card" | "no_card";

export interface OpenChargeView {
  month: string;
  totalCents: number;
  state: "scheduled" | "sent" | "declined" | "failed";
  /** Null until an attempt failed. */
  reason: UnpaidReason | null;
  nextAttemptOn: string | null;
}

export interface PlanBilling {
  /** The first month Guidesk charges, or null while the pilot is free. */
  firstMonth: string | null;
  card: PlanCardView | null;
  /** True for the owner, who alone manages the card and the plans. */
  canManage: boolean;
  /** True when the card can be removed: no paid house and nothing owed. */
  canRemoveCard: boolean;
  /** This month's days so far, and the rest of the month as the houses are now. */
  estimate: { month: string; totalCents: number };
  /** Unpaid months, oldest first. */
  open: OpenChargeView[];
}
