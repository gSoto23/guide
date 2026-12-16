import { sql } from "drizzle-orm";
import {
  costaRicaDate,
  monthBill,
  nextMonthOf,
  previousMonthOf,
  type OpenChargeState,
  type MonthBill,
  type Plan,
} from "@guidesk/domain";
import type { Database } from "../client.js";
import type { Transaction } from "../rls.js";

/**
 * A month's bill for an account from its recorded days, prices and unpaid gaps (spec 034b FR-011,
 * FR-012). Works for owners and admins under their RLS context and with system privileges.
 */
export async function accountMonthBill(
  db: Database | Transaction,
  workspaceId: string,
  month: string,
): Promise<MonthBill> {
  const first = `${month}-01`;
  const end = `${nextMonthOf(month)}-01`;
  // The month's own changes, and each house's last one before it.
  const changes = await db.execute<{
    property_id: string;
    day: string;
    plan: Plan;
    active_after: boolean;
  }>(sql`
    SELECT property_id, day::text AS day, plan, active_after
      FROM property_plan_change
     WHERE workspace_id = ${workspaceId} AND day >= ${first} AND day < ${end}
    UNION ALL
    (SELECT DISTINCT ON (property_id) property_id, day::text AS day, plan, active_after
       FROM property_plan_change
      WHERE workspace_id = ${workspaceId} AND day < ${first}
      ORDER BY property_id, property_plan_change.day DESC)`);
  const prices = await db.execute<{
    effective_on: string;
    pro_cents: number | null;
    business_cents: number | null;
  }>(sql`
    SELECT effective_on::text AS effective_on, pro_cents, business_cents
      FROM workspace_price_change
     WHERE workspace_id = ${workspaceId} AND effective_on < ${end}`);
  const gaps = await db.execute<{ failed_on: string; resolved_on: string | null }>(sql`
    SELECT failed_on::text AS failed_on, resolved_on::text AS resolved_on
      FROM plan_charge
     WHERE workspace_id = ${workspaceId} AND failed_on < ${end}
       AND (resolved_on IS NULL OR resolved_on > ${first})`);
  return monthBill({
    month,
    changes: changes.rows.map((row) => ({
      propertyId: row.property_id,
      day: row.day,
      plan: row.plan,
      activeAfter: row.active_after,
    })),
    prices: prices.rows.map((row) => ({
      effectiveOn: row.effective_on,
      proCents: row.pro_cents,
      businessCents: row.business_cents,
    })),
    notBilled: gaps.rows.map((row) => ({ from: row.failed_on, until: row.resolved_on })),
  });
}

/** The first month Guidesk charges for, or null while plans are free for everyone (B1). */
export async function firstBillingMonth(db: Database | Transaction): Promise<string | null> {
  const { rows } = await db.execute<{ billing_first_month: string | null }>(
    sql`SELECT billing_first_month FROM network_setting`,
  );
  return rows[0]?.billing_first_month ?? null;
}

/** An unpaid month, with why its last attempt failed. */
export interface OpenCharge {
  id: string;
  month: string;
  totalCents: number;
  state: OpenChargeState;
  /** Null until an attempt is confirmed declined or finds no card, and while a try is on its way. */
  reason: "card" | "no_card" | null;
  nextAttemptOn: string | null;
}

/** The account's unpaid charges, oldest first. */
export async function openCharges(
  db: Database | Transaction,
  workspaceId: string,
): Promise<OpenCharge[]> {
  const { rows } = await db.execute<{
    id: string;
    month: string;
    total_cents: number;
    status: OpenChargeState;
    next_attempt_on: string | null;
    last_result: "declined" | "no_card" | null;
  }>(sql`
    SELECT c.id, c.month, c.total_cents, c.status, c.next_attempt_on::text AS next_attempt_on,
           (SELECT a.result FROM plan_charge_attempt a
             WHERE a.charge_id = c.id AND a.result IS NOT NULL
             ORDER BY a.number DESC LIMIT 1) AS last_result
      FROM plan_charge c
     WHERE c.workspace_id = ${workspaceId} AND c.status NOT IN ('paid', 'waived')
     ORDER BY c.month`);
  return rows.map((row) => ({
    id: row.id,
    month: row.month,
    totalCents: row.total_cents,
    state: row.status,
    reason:
      row.status === "sent" ? null : row.last_result === "declined" ? "card" : row.last_result,
    nextAttemptOn: row.next_attempt_on,
  }));
}

/**
 * Whether the account still needs its card (B4): it has a paid house, an unpaid charge, or paid days
 * that no charge covers yet once charging has started.
 */
export async function needsCard(
  db: Database | Transaction,
  workspaceId: string,
  now: Date,
): Promise<boolean> {
  const { rows } = await db.execute<{ paid: boolean; open: boolean; demo: boolean }>(sql`
    SELECT w.demo,
           EXISTS (SELECT 1 FROM property p WHERE p.workspace_id = w.id
                    AND p.status = 'active' AND p.plan <> 'free') AS paid,
           EXISTS (SELECT 1 FROM plan_charge c WHERE c.workspace_id = w.id
                    AND c.status NOT IN ('paid', 'waived')) AS open
      FROM workspace w WHERE w.id = ${workspaceId}`);
  const account = rows[0];
  if (!account) return false;
  if (account.paid || account.open) return true;
  const first = await firstBillingMonth(db);
  if (account.demo || first === null) return false;
  const current = costaRicaDate(now).slice(0, 7);
  for (const month of [previousMonthOf(current), current]) {
    if (month < first) continue;
    const charged = await db.execute(
      sql`SELECT 1 FROM plan_charge WHERE workspace_id = ${workspaceId} AND month = ${month}`,
    );
    if (charged.rows.length > 0) continue;
    if ((await accountMonthBill(db, workspaceId, month)).totalCents > 0) return true;
  }
  return false;
}
