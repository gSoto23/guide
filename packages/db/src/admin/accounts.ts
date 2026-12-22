import { sql, type SQL } from "drizzle-orm";
import {
  activeHouses,
  isPlan,
  monthBounds,
  monthlyTotalCents,
  PLAN_REPLIES,
  type ChargeState,
  type PaidPlan,
  type Plan,
  type PlanMix,
} from "@guidesk/domain";
import { cardOnFile } from "../billing/cards.js";
import type { Database } from "../client.js";
import {
  monthlyAiReplies,
  openTopUps,
  pricesFor,
  replyLimit,
  topUpBalance,
  workspaceLimitInputs,
  type OpenTopUp,
} from "../plan-limits.js";

/**
 * Host accounts as staff see them (spec 027 US6, FR-030 to FR-032; spec 034a: plans per house).
 * Owner privileges: staff are not members of the workspaces. Counts, plans, prices and the
 * owner's email only; nothing about guests.
 */
export const ACCOUNTS_PAGE_SIZE = 25;

export type AccountStatus = "card_failed" | "no_card" | "at_cap" | "ok";

export interface AccountSummary {
  workspaceId: string;
  name: string;
  ownerEmail: string | null;
  properties: number;
  /** Active houses per plan. */
  mix: PlanMix;
  replies: { used: number; limit: number };
  status: AccountStatus;
}

export interface AccountsPage {
  totals: { accounts: number; properties: number };
  page: number;
  pageSize: number;
  items: AccountSummary[];
}

export interface AccountHouse {
  id: string;
  name: string;
  plan: Plan;
  status: "active" | "removed";
}

/** A month's charge as staff see it (spec 034b FR-023). */
export interface AccountCharge {
  id: string;
  month: string;
  totalCents: number;
  state: ChargeState;
  /** Why the last confirmed try failed; null when it did not, or before any. */
  reason: "card" | "no_card" | null;
  attempts: number;
  nextAttemptOn: string | null;
  reference: string | null;
}

/** Two years of months. */
const CHARGES_SHOWN = 24;

export interface AccountDetailRow extends AccountSummary {
  /** Every house: active ones first, oldest first, then removed ones. */
  houses: AccountHouse[];
  custom: { aiReplies: number | null };
  prices: { proCents: number | null; businessCents: number | null };
  extraPropertyPlan: PaidPlan | null;
  limits: { aiReplies: number };
  /** What the active houses cost a month at the account's prices, in USD cents. */
  totalCents: number;
  topUps: Omit<OpenTopUp, "used">[];
  planNote: string | null;
  /** The card's brand and last digits, never its token, and the newest charges first. */
  billing: { card: { brand: string; last4: string } | null; charges: AccountCharge[] };
  /** When staff last changed plans or their settings; the save sends it back (FR-040). */
  changedAt: string | null;
}

/** `%`, `_` and `\` match themselves in an `ILIKE … ESCAPE '\'` pattern. */
export function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/** Accounts whose name or a member's email contains the text; every account when it is blank. */
function matching(q: string): SQL {
  if (q.trim() === "") return sql`TRUE`;
  const pattern = likePattern(q.trim());
  return sql`(w.name ILIKE ${pattern} ESCAPE '\\' OR EXISTS (
    SELECT 1 FROM membership m JOIN "user" u ON u.id = m.user_id
     WHERE m.workspace_id = w.id AND u.email ILIKE ${pattern} ESCAPE '\\'))`;
}

/** How the newest confirmed try of an unpaid month ended, or null (spec 034b FR-019, FR-022). */
const UNPAID_RESULT = sql`(SELECT a.result FROM plan_charge c
     JOIN plan_charge_attempt a ON a.charge_id = c.id AND a.result IS NOT NULL
    WHERE c.workspace_id = w.id AND c.status NOT IN ('paid', 'waived')
    ORDER BY a.confirmed_at DESC, a.number DESC LIMIT 1)`;

/**
 * «Llegó al tope» when the month's replies reached the limit and no top-up has replies left; an
 * unpaid month comes first (spec 034b): «Tarjeta falló» or «Sin tarjeta».
 */
function statusOf(
  row: { unpaid_result: string | null },
  used: number,
  limit: number,
  balance: number,
): AccountStatus {
  if (row.unpaid_result === "declined") return "card_failed";
  if (row.unpaid_result === "no_card") return "no_card";
  return used >= limit && balance === 0 ? "at_cap" : "ok";
}

/**
 * `statusOf`'s «Llegó al tope» for a filter over every account (V1 FD 39): the same order of
 * statuses, and the cap of `replyCap`. The integration test holds the two together.
 */
function atCap(now: Date): SQL {
  const used = sql`(SELECT coalesce(sum(u.replies), 0) FROM chat_usage_daily u
     WHERE u.workspace_id = w.id AND u.day >= ${monthBounds(now).firstDay}::date)`;
  const plans = sql`(SELECT (CASE WHEN count(*) = count(*) FILTER (WHERE p.plan IN ('pro', 'business'))
                    AND count(*) > 0 THEN 0 ELSE ${PLAN_REPLIES.freeBase}::int END)
            + count(*) FILTER (WHERE p.plan = 'pro') * ${PLAN_REPLIES.pro}::int
            + count(*) FILTER (WHERE p.plan = 'business') * ${PLAN_REPLIES.business}::int
       FROM property p WHERE p.workspace_id = w.id AND p.status = 'active')`;
  return sql`(coalesce(${UNPAID_RESULT}, '') NOT IN ('declined', 'no_card')
    AND ${used} >= CASE
      WHEN EXISTS (SELECT 1 FROM plan_charge ch WHERE ch.workspace_id = w.id
                    AND ch.failed_on IS NOT NULL AND ch.resolved_on IS NULL)
      THEN ${PLAN_REPLIES.freeBase}::int
      ELSE coalesce(w.ai_reply_monthly_limit, ${plans}) END
    AND NOT EXISTS (SELECT 1 FROM ai_top_up a WHERE a.workspace_id = w.id
                     AND a.replies_used < a.replies_granted AND a.expires_at > ${now}))`;
}

interface AccountRow {
  [column: string]: unknown;
  id: string;
  name: string;
  owner_email: string | null;
  unpaid_result: string | null;
}

async function summaryOf(
  db: Database,
  row: AccountRow,
  now: Date,
): Promise<
  AccountSummary & { inputs: NonNullable<Awaited<ReturnType<typeof workspaceLimitInputs>>> }
> {
  const inputs = (await workspaceLimitInputs(db, row.id))!;
  const limit = replyLimit(inputs).limit;
  const used = await monthlyAiReplies(db, row.id, now);
  const balance = await topUpBalance(db, row.id, now);
  return {
    workspaceId: row.id,
    name: row.name,
    ownerEmail: row.owner_email,
    properties: activeHouses(inputs.mix),
    mix: inputs.mix,
    replies: { used, limit },
    status: statusOf(row, used, limit, balance),
    inputs,
  };
}

const OWNER_EMAIL = sql`(SELECT u.email FROM membership m JOIN "user" u ON u.id = m.user_id
   WHERE m.workspace_id = w.id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1)`;

/**
 * Spec 039 (admin drawings 01, 08): the accounts that match the search, their active houses, and
 * how many of them show «Tarjeta falló» and «Llegó al tope», whatever filter is chosen.
 */
export async function accountCounts(
  db: Database,
  options: { q?: string; now?: Date } = {},
): Promise<{ accounts: number; properties: number; cardFailed: number; atCap: number }> {
  const now = options.now ?? new Date();
  const { rows } = await db.execute<{
    accounts: number;
    properties: number;
    card_failed: number;
    at_cap: number;
  }>(sql`
    SELECT count(*)::int AS accounts,
           coalesce(sum((SELECT count(*) FROM property p
                          WHERE p.workspace_id = w.id AND p.status = 'active')), 0)::int AS properties,
           count(*) FILTER (WHERE ${UNPAID_RESULT} = 'declined')::int AS card_failed,
           count(*) FILTER (WHERE ${atCap(now)})::int AS at_cap
      FROM workspace w
     WHERE w.status = 'active' AND ${matching(options.q ?? "")}`);
  const row = rows[0];
  return {
    accounts: Number(row?.accounts ?? 0),
    properties: Number(row?.properties ?? 0),
    cardFailed: Number(row?.card_failed ?? 0),
    atCap: Number(row?.at_cap ?? 0),
  };
}

/**
 * Spec 039 (admin drawing 01): how many accounts' cards were declined, and the first of them by
 * name with the day of its next try, for «Por atender».
 */
export async function declinedAccounts(db: Database): Promise<{
  count: number;
  first: { workspaceId: string; name: string; nextAttemptOn: string | null } | null;
}> {
  const { rows } = await db.execute<{
    id: string;
    name: string;
    next_attempt_on: string | null;
    total: number;
  }>(sql`
    SELECT w.id, w.name, count(*) OVER ()::int AS total,
           (SELECT c.next_attempt_on::text FROM plan_charge c
             WHERE c.workspace_id = w.id AND c.status NOT IN ('paid', 'waived')
             ORDER BY c.month LIMIT 1) AS next_attempt_on
      FROM workspace w
     WHERE w.status = 'active' AND ${UNPAID_RESULT} = 'declined'
     ORDER BY w.name, w.id
     LIMIT 1`);
  const row = rows[0];
  return {
    count: Number(row?.total ?? 0),
    first: row ? { workspaceId: row.id, name: row.name, nextAttemptOn: row.next_attempt_on } : null,
  };
}

/** A page of 25 accounts, newest first, with the totals of every match (FR-030, FR-032). */
export async function listAccounts(
  db: Database,
  options: {
    q?: string;
    page?: number;
    now?: Date;
    /** «Tarjeta falló» (spec 034b US5) or «Llegó al tope» (V1 FD 39). */
    status?: "card_failed" | "at_cap";
  } = {},
): Promise<AccountsPage> {
  const now = options.now ?? new Date();
  const where = sql`${matching(options.q ?? "")}
    ${options.status === "card_failed" ? sql`AND ${UNPAID_RESULT} = 'declined'` : sql``}
    ${options.status === "at_cap" ? sql`AND ${atCap(now)}` : sql``}`;
  const page = Math.max(1, options.page ?? 1);
  const totals = await db.execute<{ accounts: number; properties: number }>(sql`
    SELECT count(*)::int AS accounts,
           coalesce(sum((SELECT count(*) FROM property p
                          WHERE p.workspace_id = w.id AND p.status = 'active')), 0)::int AS properties
      FROM workspace w
     WHERE w.status = 'active' AND ${where}`);
  const rows = await db.execute<AccountRow>(sql`
    SELECT w.id, w.name, ${OWNER_EMAIL} AS owner_email, ${UNPAID_RESULT} AS unpaid_result
      FROM workspace w
     WHERE w.status = 'active' AND ${where}
     ORDER BY w.created_at DESC, w.id
     LIMIT ${ACCOUNTS_PAGE_SIZE} OFFSET ${(page - 1) * ACCOUNTS_PAGE_SIZE}`);
  const items: AccountSummary[] = [];
  for (const row of rows.rows) {
    const { inputs: _inputs, ...summary } = await summaryOf(db, row, now);
    items.push(summary);
  }
  return {
    totals: {
      accounts: Number(totals.rows[0]?.accounts ?? 0),
      properties: Number(totals.rows[0]?.properties ?? 0),
    },
    page,
    pageSize: ACCOUNTS_PAGE_SIZE,
    items,
  };
}

/** One account with its houses, plan settings, cap and open top-ups; null when unknown. */
export async function accountDetail(
  db: Database,
  workspaceId: string,
  now: Date = new Date(),
): Promise<AccountDetailRow | null> {
  const found = await db.execute<
    AccountRow & { plan_note: string | null; plan_changed_at: Date | string | null }
  >(sql`
    SELECT w.id, w.name, w.plan_note, w.plan_changed_at, ${OWNER_EMAIL} AS owner_email,
           ${UNPAID_RESULT} AS unpaid_result
      FROM workspace w WHERE w.id = ${workspaceId}`);
  const row = found.rows[0];
  if (!row) return null;
  const { inputs, ...summary } = await summaryOf(db, row, now);
  const houses = await db.execute<{ id: string; name: string; plan: string; status: string }>(sql`
    SELECT id, name, plan, status FROM property
     WHERE workspace_id = ${workspaceId}
     ORDER BY (status = 'active') DESC, created_at, id`);
  const card = await cardOnFile(db, workspaceId);
  return {
    ...summary,
    houses: houses.rows.map((house) => ({
      id: house.id,
      name: house.name,
      plan: isPlan(house.plan) ? house.plan : "free",
      status: house.status === "active" ? "active" : "removed",
    })),
    custom: { aiReplies: inputs.aiReplyMonthlyLimit },
    prices: { proCents: inputs.proPriceCents, businessCents: inputs.businessPriceCents },
    extraPropertyPlan: inputs.extraPropertyPlan,
    limits: { aiReplies: summary.replies.limit },
    totalCents: monthlyTotalCents(inputs.mix, pricesFor(inputs)),
    topUps: (await openTopUps(db, workspaceId, now)).map(({ used: _used, ...topUp }) => topUp),
    planNote: row.plan_note,
    billing: {
      card: card && { brand: card.brand, last4: card.last4 },
      charges: await accountCharges(db, workspaceId),
    },
    changedAt: row.plan_changed_at === null ? null : new Date(row.plan_changed_at).toISOString(),
  };
}

async function accountCharges(db: Database, workspaceId: string): Promise<AccountCharge[]> {
  const { rows } = await db.execute<{
    id: string;
    month: string;
    total_cents: number;
    status: ChargeState;
    next_attempt_on: string | null;
    receipt_reference: string | null;
    attempts: number;
    last_result: "paid" | "declined" | "no_card" | null;
  }>(sql`
    SELECT c.id, c.month, c.total_cents, c.status, c.next_attempt_on::text AS next_attempt_on,
           c.receipt_reference,
           (SELECT count(*)::int FROM plan_charge_attempt a WHERE a.charge_id = c.id) AS attempts,
           (SELECT a.result FROM plan_charge_attempt a
             WHERE a.charge_id = c.id AND a.result IS NOT NULL
             ORDER BY a.number DESC LIMIT 1) AS last_result
      FROM plan_charge c
     WHERE c.workspace_id = ${workspaceId}
     ORDER BY c.month DESC LIMIT ${CHARGES_SHOWN}`);
  return rows.map((row) => ({
    id: row.id,
    month: row.month,
    totalCents: row.total_cents,
    state: row.status,
    reason:
      row.status === "paid" || row.last_result === "paid" || row.last_result === null
        ? null
        : row.last_result === "declined"
          ? "card"
          : "no_card",
    attempts: row.attempts,
    nextAttemptOn: row.next_attempt_on,
    reference: row.receipt_reference,
  }));
}
