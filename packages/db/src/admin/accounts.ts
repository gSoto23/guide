import { sql, type SQL } from "drizzle-orm";
import {
  activeHouses,
  isPlan,
  monthlyTotalCents,
  type PaidPlan,
  type Plan,
  type PlanMix,
} from "@guidesk/domain";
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

export type AccountStatus = "demo" | "at_cap" | "ok";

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

/**
 * «Llegó al tope» when the month's replies reached the limit and no top-up has replies left;
 * «Demostración» first (FR-031).
 */
function statusOf(demo: boolean, used: number, limit: number, balance: number): AccountStatus {
  if (demo) return "demo";
  return used >= limit && balance === 0 ? "at_cap" : "ok";
}

async function summaryOf(
  db: Database,
  row: { id: string; name: string; demo: boolean; owner_email: string | null },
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
    status: statusOf(row.demo, used, limit, balance),
    inputs,
  };
}

const OWNER_EMAIL = sql`(SELECT u.email FROM membership m JOIN "user" u ON u.id = m.user_id
   WHERE m.workspace_id = w.id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1)`;

/** A page of 25 accounts, newest first, with the totals of every match (FR-030, FR-032). */
export async function listAccounts(
  db: Database,
  options: { q?: string; page?: number; now?: Date; includeDemo?: boolean } = {},
): Promise<AccountsPage> {
  // Spec 035 FR-012: demo accounts are listed and counted only with «Incluir demo».
  const where = options.includeDemo
    ? matching(options.q ?? "")
    : sql`${matching(options.q ?? "")} AND NOT w.demo`;
  const page = Math.max(1, options.page ?? 1);
  const now = options.now ?? new Date();
  const totals = await db.execute<{ accounts: number; properties: number }>(sql`
    SELECT count(*)::int AS accounts,
           coalesce(sum((SELECT count(*) FROM property p
                          WHERE p.workspace_id = w.id AND p.status = 'active')), 0)::int AS properties
      FROM workspace w
     WHERE w.status = 'active' AND ${where}`);
  const rows = await db.execute<{
    id: string;
    name: string;
    demo: boolean;
    owner_email: string | null;
  }>(sql`
    SELECT w.id, w.name, w.demo, ${OWNER_EMAIL} AS owner_email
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
  const found = await db.execute<{
    id: string;
    name: string;
    demo: boolean;
    owner_email: string | null;
    plan_note: string | null;
    plan_changed_at: Date | string | null;
  }>(sql`
    SELECT w.id, w.name, w.demo, w.plan_note, w.plan_changed_at, ${OWNER_EMAIL} AS owner_email
      FROM workspace w WHERE w.id = ${workspaceId}`);
  const row = found.rows[0];
  if (!row) return null;
  const { inputs, ...summary } = await summaryOf(db, row, now);
  const houses = await db.execute<{ id: string; name: string; plan: string; status: string }>(sql`
    SELECT id, name, plan, status FROM property
     WHERE workspace_id = ${workspaceId}
     ORDER BY (status = 'active') DESC, created_at, id`);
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
    changedAt: row.plan_changed_at === null ? null : new Date(row.plan_changed_at).toISOString(),
  };
}
