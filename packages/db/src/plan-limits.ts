import { sql } from "drizzle-orm";
import {
  EMPTY_MIX,
  exampleReplyCeiling,
  isPaidPlan,
  isPlan,
  limitBasis,
  monthBounds,
  planPrices,
  replyCap,
  type PaidPlan,
  type PlanMix,
  type PlanPrices,
  type ReplyCapSource,
} from "@guidesk/domain";
import type { Database } from "./client.js";
import type { Transaction } from "./rls.js";

/**
 * A workspace's plan mix, its plan settings, and its derived-limit overrides (spec 034a; feature
 * 011 R2).
 */
export interface WorkspaceLimitInputs {
  status: "active" | "pending_deletion";
  /** Active houses per plan; removed ones never count. */
  mix: PlanMix;
  /** The custom monthly AI reply cap staff set; null uses the plans. */
  aiReplyMonthlyLimit: number | null;
  /** Volume prices per house per month in USD cents; null is the list price. */
  proPriceCents: number | null;
  businessPriceCents: number | null;
  /** The plan of houses added after the 2 Free ones; null when none can be added. */
  extraPropertyPlan: PaidPlan | null;
  /** Feature 003 overrides for the derived daily guide AI and media limits. */
  guideAiDailyLimit: number | null;
  mediaStorageLimitMb: number | null;
  /**
   * A month's charge is unpaid after its last retry (spec 034b FR-020). Members below admin do not
   * see charges, so only managers and jobs may use the reply cap.
   */
  paymentFailed: boolean;
  /**
   * The workspace holds the stage's public example stay (spec 039): its month's reply cap never
   * passes `EXAMPLE_STAY.repliesPerMonth`, and its top-ups never answer.
   */
  publicExample: boolean;
}

const numberOrNull = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

/** Adds `count` houses on `plan` to a mix; unknown plans count as Free. */
export function addToMix(mix: PlanMix, plan: string, count: number): PlanMix {
  const key = isPlan(plan) ? plan : "free";
  return { ...mix, [key]: mix[key] + count };
}

/**
 * Reads the inputs in one query. Works under a member's RLS context (the workspace row and its
 * properties are visible to members) and with system privileges in jobs. Null when not visible.
 */
export async function workspaceLimitInputs(
  db: Database | Transaction,
  workspaceId: string,
): Promise<WorkspaceLimitInputs | null> {
  const result = await db.execute<{
    status: string;
    ai_reply_monthly_limit: number | null;
    pro_price_cents: number | null;
    business_price_cents: number | null;
    extra_property_plan: string | null;
    guide_ai_daily_limit: number | null;
    media_storage_limit_mb: number | null;
    mix: Record<string, number> | null;
    payment_failed: boolean;
    public_example: boolean;
  }>(sql`
    SELECT w.status, w.ai_reply_monthly_limit, w.pro_price_cents, w.business_price_cents,
           w.extra_property_plan, w.guide_ai_daily_limit, w.media_storage_limit_mb,
           (SELECT jsonb_object_agg(c.plan, c.n)
              FROM (SELECT p.plan, count(*)::int AS n FROM property p
                     WHERE p.workspace_id = w.id AND p.status = 'active'
                     GROUP BY p.plan) c) AS mix,
           EXISTS (SELECT 1 FROM plan_charge ch
                    WHERE ch.workspace_id = w.id AND ch.failed_on IS NOT NULL
                      AND ch.resolved_on IS NULL) AS payment_failed,
           EXISTS (SELECT 1 FROM stay s
                    WHERE s.workspace_id = w.id AND s.public_example) AS public_example
      FROM workspace w
     WHERE w.id = ${workspaceId}`);
  const row = result.rows[0];
  if (!row) return null;
  let mix = EMPTY_MIX;
  for (const [plan, count] of Object.entries(row.mix ?? {})) mix = addToMix(mix, plan, count);
  return {
    status: row.status === "pending_deletion" ? "pending_deletion" : "active",
    mix,
    aiReplyMonthlyLimit: numberOrNull(row.ai_reply_monthly_limit),
    proPriceCents: numberOrNull(row.pro_price_cents),
    businessPriceCents: numberOrNull(row.business_price_cents),
    extraPropertyPlan: isPaidPlan(row.extra_property_plan) ? row.extra_property_plan : null,
    guideAiDailyLimit: numberOrNull(row.guide_ai_daily_limit),
    mediaStorageLimitMb: numberOrNull(row.media_storage_limit_mb),
    paymentFailed: row.payment_failed,
    publicExample: row.public_example,
  };
}

/**
 * The month's AI reply cap (spec 034a FR-006, 034b FR-020): 50 while unpaid, the custom cap or the
 * plans' sum; in the public example's workspace never above its ceiling (spec 039).
 */
export function replyLimit(inputs: WorkspaceLimitInputs): {
  limit: number;
  source: ReplyCapSource;
} {
  const cap = replyCap(inputs.mix, inputs.aiReplyMonthlyLimit, inputs.paymentFailed);
  return inputs.publicExample ? { ...cap, limit: exampleReplyCeiling(cap.limit) } : cap;
}

/** The account's prices per house (spec 034a FR-012). */
export function pricesFor(inputs: WorkspaceLimitInputs): PlanPrices {
  return planPrices({ proCents: inputs.proPriceCents, businessCents: inputs.businessPriceCents });
}

/** The house count that sizes the derived daily limits (feature 011 FR-005). */
export function derivedBasis(inputs: WorkspaceLimitInputs): number {
  return limitBasis(inputs.mix);
}

/**
 * AI replies this month (feature 011 R3; spec 035 FR-037, the Costa Rica month): the daily counts
 * of every model reply (guide chat and tests) since the 1st. Members may read the counts of their
 * workspace.
 */
export async function monthlyAiReplies(
  db: Database | Transaction,
  workspaceId: string,
  now: Date = new Date(),
): Promise<number> {
  const { firstDay } = monthBounds(now);
  const result = await db.execute<{ replies: number }>(sql`
    SELECT coalesce(sum(replies), 0)::int AS replies
      FROM chat_usage_daily
     WHERE workspace_id = ${workspaceId} AND day >= ${firstDay}::date`);
  return Number(result.rows[0]?.replies ?? 0);
}

/** A workspace's top-ups that still count: unexpired, with replies left (feature 019). */
export interface OpenTopUp {
  id: string;
  granted: number;
  used: number;
  remaining: number;
  addedAt: string;
  expiresAt: string;
}

/**
 * AI replies left in the workspace's unexpired top-ups at `now` (feature 019 FR-006, FR-007).
 * Members may read the rows of their workspace; jobs read with system privileges.
 */
export async function topUpBalance(
  db: Database | Transaction,
  workspaceId: string,
  now: Date = new Date(),
): Promise<number> {
  const result = await db.execute<{ balance: number }>(sql`
    SELECT coalesce(sum(replies_granted - replies_used), 0)::int AS balance
      FROM ai_top_up
     WHERE workspace_id = ${workspaceId} AND replies_used < replies_granted
       AND expires_at > ${now}`);
  return Number(result.rows[0]?.balance ?? 0);
}

/** The open top-ups, oldest first (the order replies are taken in), at most `limit`. */
export async function openTopUps(
  db: Database | Transaction,
  workspaceId: string,
  now: Date = new Date(),
  limit = 20,
): Promise<OpenTopUp[]> {
  const result = await db.execute<{
    id: string;
    replies_granted: number;
    replies_used: number;
    created_at: Date;
    expires_at: Date;
  }>(sql`
    SELECT id, replies_granted, replies_used, created_at, expires_at
      FROM ai_top_up
     WHERE workspace_id = ${workspaceId} AND replies_used < replies_granted
       AND expires_at > ${now}
     ORDER BY created_at, id
     LIMIT ${limit}`);
  return result.rows.map((row) => ({
    id: row.id,
    granted: Number(row.replies_granted),
    used: Number(row.replies_used),
    remaining: Number(row.replies_granted) - Number(row.replies_used),
    addedAt: new Date(row.created_at).toISOString(),
    expiresAt: new Date(row.expires_at).toISOString(),
  }));
}

/**
 * Takes one AI reply from the oldest open top-up (feature 019 FR-006, research R4). One conditional
 * update: a row another transaction holds is skipped, and `replies_used` never passes
 * `replies_granted`, so a balance never goes below zero. Returns the top-up's ID, or null when no
 * reply was left. System privileges only (the worker).
 */
export async function takeTopUpReply(
  db: Database | Transaction,
  workspaceId: string,
): Promise<string | null> {
  const result = await db.execute<{ id: string }>(sql`
    UPDATE ai_top_up SET replies_used = replies_used + 1
     WHERE id = (
       SELECT id FROM ai_top_up
        WHERE workspace_id = ${workspaceId} AND replies_used < replies_granted
          AND expires_at > now()
        ORDER BY created_at, id
        LIMIT 1
        FOR UPDATE SKIP LOCKED)
       AND replies_used < replies_granted
    RETURNING id`);
  return result.rows[0]?.id ?? null;
}
