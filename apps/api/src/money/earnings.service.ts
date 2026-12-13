import { Inject, Injectable } from "@nestjs/common";
import { sql, type SQL } from "drizzle-orm";
import type { EarningRow, HostEarnings, PayoutDetailsSummary } from "@guidesk/contracts";
import type { DbHandle } from "@guidesk/db";
import { costaRicaDate, nextMonthOf, planHostShares } from "@guidesk/domain";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";

/** Costa Rica has no daylight saving time: its months start at 00:00 UTC−6. */
const monthStart = (month: string) => `${month}-01T00:00:00-06:00`;
const ROWS_LIMIT = 500;

type ShareRow = {
  purchase_id: string;
  earned_at: Date;
  share_crc: number;
  unpaid_crc: number;
  all_paid: boolean;
  paid_on: string | null;
};

type PurchaseRow = {
  purchase_id: string;
  purchase_crc: number;
  business_id: string;
  business_name: string;
  property_id: string | null;
  property_name: string | null;
  settled: boolean;
  frozen_on: string | null;
};

/**
 * «Ganancias» (spec 031 US3, FR-018 to FR-024; contracts/money-api.md). The workspace's earnings
 * and payouts are read in the request's transaction, where row-level security limits them to its
 * owners and admins. Whether each purchase's statements are paid, and the business's name, are read
 * with the system handle for those purchases only: hosts never see a business's statement.
 */
@Injectable()
export class EarningsService {
  constructor(
    private readonly requestDb: RequestDb,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  /**
   * The share generated in a month (Costa Rica months): every purchase whose share was first
   * earned that month, net of its reversals. Ganancias' «Generado este mes» and Inicio's «Este
   * mes» both come from {@link generatedSql}, so they cannot drift (spec 032a FR-006).
   */
  async monthGenerated(
    workspaceId: string,
    options: { propertyId?: string; now?: Date } = {},
  ): Promise<{ crc: number; count: number }> {
    const month = costaRicaDate(options.now ?? new Date()).slice(0, 7);
    const { rows } = await this.requestDb.current().execute<{ crc: number; n: number }>(sql`
      WITH g AS (${this.generatedSql(workspaceId, month, options.propertyId)})
      SELECT coalesce(sum(share_crc), 0)::int AS crc, count(*)::int AS n FROM g
    `);
    return { crc: rows[0]?.crc ?? 0, count: rows[0]?.n ?? 0 };
  }

  /** One row per purchase with a non-zero share first earned in `month`. */
  private generatedSql(workspaceId: string, month: string, propertyId?: string): SQL {
    return sql`
      SELECT he.purchase_id, sum(he.amount_crc) AS share_crc
      FROM host_earning he
      WHERE he.workspace_id = ${workspaceId}
        ${propertyId ? sql`AND he.property_id = ${propertyId}` : sql``}
      GROUP BY he.purchase_id
      HAVING min(he.earned_at) >= ${monthStart(month)}::timestamptz
        AND min(he.earned_at) < ${monthStart(nextMonthOf(month))}::timestamptz
        AND sum(he.amount_crc) <> 0`;
  }

  async read(workspaceId: string, month?: string, now = new Date()): Promise<HostEarnings> {
    const today = costaRicaDate(now);
    const theMonth = month ?? today.slice(0, 7);
    const from = monthStart(theMonth);
    const to = monthStart(nextMonthOf(theMonth));
    const tx = this.requestDb.current();

    // Every purchase with an unpaid share (for the next payout), and the month's purchases.
    const { rows: shares } = await tx.execute<ShareRow>(sql`
      SELECT he.purchase_id, min(he.earned_at) AS earned_at,
        sum(he.amount_crc)::int AS share_crc,
        coalesce(sum(he.amount_crc) FILTER (WHERE p.status IS DISTINCT FROM 'paid'), 0)::int
          AS unpaid_crc,
        bool_and(coalesce(p.status = 'paid', false)) AS all_paid,
        max(p.paid_on)::text AS paid_on
      FROM host_earning he
      LEFT JOIN payout_line pl ON pl.host_earning_id = he.id
      LEFT JOIN payout p ON p.id = pl.payout_id
      WHERE he.workspace_id = ${workspaceId}
      GROUP BY he.purchase_id
      HAVING coalesce(sum(he.amount_crc) FILTER (WHERE p.status IS DISTINCT FROM 'paid'), 0) <> 0
        OR (min(he.earned_at) >= ${from}::timestamptz AND min(he.earned_at) < ${to}::timestamptz)
    `);
    const ids = shares.map((share) => share.purchase_id);
    const { rows: purchases } =
      ids.length === 0
        ? { rows: [] as PurchaseRow[] }
        : await this.handle.db.execute<PurchaseRow>(sql`
            SELECT pu.id AS purchase_id, pu.total_crc AS purchase_crc, b.id AS business_id,
              b.name AS business_name, pr.id AS property_id, pr.name AS property_name,
              (count(l.id) > 0 AND bool_and(coalesce(s.status = 'paid', false))) AS settled,
              (SELECT min(pb.payout_on)::text
                 FROM host_earning e
                 JOIN payout_line pl ON pl.host_earning_id = e.id
                 JOIN payout p ON p.id = pl.payout_id AND p.status = 'pending'
                 JOIN payout_batch pb ON pb.id = p.batch_id
                 WHERE e.purchase_id = pu.id) AS frozen_on
            FROM purchase pu
            JOIN business b ON b.id = pu.business_id
            JOIN host_earning he ON he.purchase_id = pu.id AND he.source = 'purchase'
              AND he.workspace_id = ${workspaceId}
            LEFT JOIN property pr ON pr.id = he.property_id
            LEFT JOIN business_statement_line l ON l.purchase_id = pu.id
            LEFT JOIN business_statement s ON s.id = l.statement_id
            WHERE pu.id = ANY(${`{${ids.join(",")}}`}::uuid[])
            GROUP BY pu.id, b.id, pr.id
          `);
    // bigint: a year of payouts can pass 2^31 colones; Postgres returns it as text (review NIT 6).
    const { rows: totals } = await tx.execute<{
      count: number;
      amount: string;
      generated_crc: number;
      generated_n: number;
    }>(sql`
      WITH g AS (${this.generatedSql(workspaceId, theMonth)})
      SELECT count(*)::int AS count, coalesce(sum(amount_crc), 0)::bigint AS amount,
        (SELECT coalesce(sum(share_crc), 0)::int FROM g) AS generated_crc,
        (SELECT count(*)::int FROM g) AS generated_n
      FROM payout
      WHERE workspace_id = ${workspaceId} AND status = 'paid'
        AND paid_on >= ${`${today.slice(0, 4)}-01-01`}::date
    `);
    const { rows: details } = await tx.execute<{
      method: PayoutDetailsSummary["method"];
      hint: string;
      changed_at: Date;
    }>(sql`
      SELECT method, hint, changed_at FROM payout_details WHERE workspace_id = ${workspaceId}
    `);

    const byPurchase = new Map(purchases.map((row) => [row.purchase_id, row]));
    const plan = planHostShares(
      shares.map((share) => ({
        purchaseId: share.purchase_id,
        shareCrc: share.share_crc,
        unpaidCrc: share.unpaid_crc,
        earnedOn: costaRicaDate(new Date(share.earned_at)),
        settled: byPurchase.get(share.purchase_id)?.settled ?? false,
        frozenOn: byPurchase.get(share.purchase_id)?.frozen_on ?? null,
        paidOn: share.all_paid ? share.paid_on : null,
      })),
      today,
    );
    const views = new Map(plan.shares.map((view) => [view.purchaseId, view]));
    const inMonth = shares
      .filter((share) => {
        const earnedAt = new Date(share.earned_at).getTime();
        return (
          share.share_crc !== 0 &&
          earnedAt >= new Date(from).getTime() &&
          earnedAt < new Date(to).getTime()
        );
      })
      .sort((a, b) => new Date(b.earned_at).getTime() - new Date(a.earned_at).getTime());
    const rows: EarningRow[] = [];
    for (const share of inMonth.slice(0, ROWS_LIMIT)) {
      const purchase = byPurchase.get(share.purchase_id);
      const view = views.get(share.purchase_id);
      if (!purchase || !view) continue;
      rows.push({
        purchaseId: share.purchase_id,
        earnedAt: new Date(share.earned_at).toISOString(),
        property: purchase.property_id
          ? { id: purchase.property_id, name: purchase.property_name ?? "" }
          : null,
        business: { id: purchase.business_id, name: purchase.business_name },
        purchaseCrc: Number(purchase.purchase_crc),
        shareCrc: share.share_crc,
        status: view.status,
        payoutOn: view.payoutOn,
        paidOn: view.paidOn,
      });
    }
    const detail = details[0];
    return {
      month: theMonth,
      tiles: {
        generatedCrc: totals[0]?.generated_crc ?? 0,
        generatedCount: totals[0]?.generated_n ?? 0,
        next: plan.next,
        paidThisYearCrc: Number(totals[0]?.amount ?? 0),
        paidThisYearCount: totals[0]?.count ?? 0,
      },
      rows,
      unpaidCrc: shares.reduce((sum, share) => sum + share.unpaid_crc, 0),
      details: detail
        ? {
            method: detail.method,
            hint: detail.hint,
            changedAt: new Date(detail.changed_at).toISOString(),
          }
        : null,
    };
  }
}
