import { sql } from "drizzle-orm";
import { planPrices } from "@guidesk/domain";
import type { Transaction } from "../rls.js";

/** An account whose owner must hear when charging starts. */
export interface AccountToNotify {
  id: string;
  name: string;
  hasCard: boolean;
  /** A whole month with the houses as they are. */
  monthlyCents: number;
}

/**
 * Accounts that would pay and whose owner has not been told about this first month (FR-018). The
 * stamp is written here, so the caller queues the email in the same transaction and it goes out once.
 * An account at USD 0 is left for a later run: its prices or its houses can still change.
 */
export async function claimBillingNotices(
  tx: Transaction,
  firstMonth: string,
): Promise<AccountToNotify[]> {
  const { rows } = await tx.execute<{
    id: string;
    name: string;
    has_card: boolean;
    pro: number;
    business: number;
    pro_price_cents: number | null;
    business_price_cents: number | null;
  }>(sql`
    SELECT w.id, w.name, w.pro_price_cents, w.business_price_cents, h.pro, h.business,
           EXISTS (SELECT 1 FROM plan_card k
                    WHERE k.workspace_id = w.id AND k.removed_at IS NULL) AS has_card
      FROM workspace w
     CROSS JOIN LATERAL (
       SELECT count(*) FILTER (WHERE p.plan = 'pro')::int AS pro,
              count(*) FILTER (WHERE p.plan = 'business')::int AS business
         FROM property p WHERE p.workspace_id = w.id AND p.status = 'active') h
     WHERE w.status = 'active' AND NOT w.demo AND h.pro + h.business > 0
       AND w.billing_notice_month IS DISTINCT FROM ${firstMonth}
       FOR UPDATE OF w`);
  const accounts: AccountToNotify[] = [];
  for (const row of rows) {
    const prices = planPrices({
      proCents: row.pro_price_cents,
      businessCents: row.business_price_cents,
    });
    const monthlyCents = row.pro * prices.proCents + row.business * prices.businessCents;
    if (monthlyCents === 0) continue;
    await tx.execute(
      sql`UPDATE workspace SET billing_notice_month = ${firstMonth} WHERE id = ${row.id}`,
    );
    accounts.push({ id: row.id, name: row.name, hasCard: row.has_card, monthlyCents });
  }
  return accounts;
}
