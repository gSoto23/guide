import type { BillablePurchase, CreditableRedemption, CreditableReversal } from "@guidesk/domain";
import { sql } from "drizzle-orm";
import type { Database } from "./client.js";
import type { Transaction } from "./rls.js";

/** A purchase the next statement must bill, with what the screens show of it. */
export interface StatementSourcePurchase extends BillablePurchase {
  deviceTime: Date;
  code: string;
  hasInvoice: boolean;
  /** Spec 039: a receipt photo was given, whatever its state. */
  hasPhoto: boolean;
  /** Guidesk's plus the host's rate as stored on the purchase, never apart (spec 039). */
  commissionBp: number;
}

export interface StatementSourceRedemption extends CreditableRedemption {
  createdAt: Date;
  points: number;
}

export interface StatementSourceReversal extends CreditableReversal {
  createdAt: Date;
  points: number;
}

export interface StatementSources {
  purchases: StatementSourcePurchase[];
  redemptions: StatementSourceRedemption[];
  reversals: StatementSourceReversal[];
}

/**
 * What a business's statement for the month ending at `monthEnd` must hold (spec 031 FR-002,
 * research D1, D14): its purchases made before `monthEnd` that were never billed (live ones) or
 * whose billed sum differs from their current commission, its redemptions never credited and not
 * reversed, and the reversed ones already credited whose credit was not given back yet (spec 033b
 * FR-009, research R3). The month close inserts the lines `statementLines` makes of these; P5's
 * running month shows them.
 */
export async function statementSources(
  db: Database | Transaction,
  businessId: string,
  monthEnd: Date,
  timeZone: string,
): Promise<StatementSources> {
  const purchases = await db.execute<{
    id: string;
    made_month: string;
    total_crc: number;
    commission_crc: number;
    live: boolean;
    billed_crc: string | null;
    line_count: string;
    device_time: Date | string;
    code: string;
    has_invoice: boolean;
    has_photo: boolean;
    commission_bp: number;
  }>(sql`
    SELECT p.id, to_char(p.device_time AT TIME ZONE ${timeZone}, 'YYYY-MM') AS made_month,
      p.total_crc, p.code, p.device_time, p.invoice_photo_id IS NOT NULL AS has_photo,
      p.guidesk_commission_bp + p.host_commission_bp AS commission_bp,
      EXISTS (SELECT 1 FROM invoice_photo ph WHERE ph.id = p.invoice_photo_id AND ph.status = 'ready')
        AS has_invoice,
      CASE WHEN p.cancelled_at IS NULL THEN p.guidesk_commission_crc + p.host_commission_crc ELSE 0 END
        AS commission_crc,
      p.cancelled_at IS NULL AS live, l.billed_crc, l.line_count
    FROM purchase p
    CROSS JOIN LATERAL (
      SELECT sum(x.amount_crc) AS billed_crc, count(*) AS line_count
      FROM business_statement_line x WHERE x.purchase_id = p.id
    ) l
    WHERE p.business_id = ${businessId} AND p.device_time < ${monthEnd}
      AND (
        (l.line_count = 0 AND p.cancelled_at IS NULL)
        OR (l.line_count > 0 AND l.billed_crc <> CASE WHEN p.cancelled_at IS NULL
          THEN p.guidesk_commission_crc + p.host_commission_crc ELSE 0 END)
      )
    ORDER BY p.device_time, p.id
  `);
  const redemptions = await db.execute<{
    id: string;
    cost_crc: number;
    points: number;
    created_at: Date | string;
  }>(sql`
    SELECT r.id, r.cost_crc, r.points, r.created_at
    FROM redemption r
    WHERE r.business_id = ${businessId} AND r.created_at < ${monthEnd}
      AND NOT EXISTS (SELECT 1 FROM business_statement_line x WHERE x.redemption_id = r.id)
      AND NOT EXISTS (SELECT 1 FROM redemption_reversal v WHERE v.redemption_id = r.id)
    ORDER BY r.created_at, r.id
  `);
  const reversals = await db.execute<{
    id: string;
    cost_crc: number;
    points: number;
    created_at: Date | string;
    made_month: string;
  }>(sql`
    SELECT r.id, r.cost_crc, r.points, r.created_at,
      to_char(r.created_at AT TIME ZONE ${timeZone}, 'YYYY-MM') AS made_month
    FROM redemption r
    JOIN redemption_reversal v ON v.redemption_id = r.id
    WHERE r.business_id = ${businessId} AND v.reversed_at < ${monthEnd}
      AND EXISTS (SELECT 1 FROM business_statement_line x
        WHERE x.redemption_id = r.id AND x.kind = 'credit')
      AND NOT EXISTS (SELECT 1 FROM business_statement_line x
        WHERE x.redemption_id = r.id AND x.kind = 'reversal')
    ORDER BY v.reversed_at, r.id
  `);
  return {
    purchases: purchases.rows.map((row) => ({
      purchaseId: row.id,
      madeMonth: row.made_month,
      totalCrc: Number(row.total_crc),
      commissionCrc: Number(row.commission_crc),
      live: row.live,
      billedCrc: Number(row.billed_crc ?? 0),
      hasLine: Number(row.line_count) > 0,
      deviceTime: new Date(row.device_time),
      code: row.code,
      hasInvoice: row.has_invoice,
      hasPhoto: row.has_photo,
      commissionBp: Number(row.commission_bp),
    })),
    redemptions: redemptions.rows.map((row) => ({
      redemptionId: row.id,
      costCrc: Number(row.cost_crc),
      points: Number(row.points),
      createdAt: new Date(row.created_at),
    })),
    reversals: reversals.rows.map((row) => ({
      redemptionId: row.id,
      costCrc: Number(row.cost_crc),
      madeMonth: row.made_month,
      points: Number(row.points),
      createdAt: new Date(row.created_at),
    })),
  };
}
