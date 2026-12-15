import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { AuditPage, AuditRedemptionDetail, AuditRedemptionRow } from "@guidesk/contracts";
import { businessOwnerAddresses, type DbHandle } from "@guidesk/db";
import { ADMIN_AUDIT_PAGE_SIZE, costaRicaDate, maskBenefitCode } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { auditCounts, iso, monthBounds, realOnly, staffNames } from "./audit-reads.js";

export type RedemptionRecord = {
  id: string;
  business_id: string;
  business_name: string;
  business_status: AuditRedemptionRow["business"]["status"];
  business_demo: boolean;
  benefit_code_id: string | null;
  code: string;
  points: number;
  created_at: Date | string;
  reversal_reason: string | null;
  reversed_by: string | null;
  reversed_at: Date | string | null;
};

const REDEMPTION_COLUMNS = sql`
  r.id, r.business_id, b.name AS business_name, b.status AS business_status,
  b.demo AS business_demo, r.benefit_code_id, r.code, r.points, r.created_at,
  v.reason AS reversal_reason, v.reversed_by, v.reversed_at`;

const FROM_REDEMPTIONS = sql`
  FROM redemption r
  JOIN business b ON b.id = r.business_id
  LEFT JOIN redemption_reversal v ON v.redemption_id = r.id`;

export interface RedemptionsQuery {
  month?: string;
  businessId?: string;
  codeId?: string;
  page: number;
  includeDemo: boolean;
}

/**
 * «Canjes» in «Todas las compras» (A4; spec 033b FR-015, FR-016): redemptions newest first by
 * month, business or code, and one redemption with its items and reversal. Staff only, under the
 * staff read policies; codes masked unless staff looked one up. No agreed cost (contract).
 */
@Injectable()
export class RedemptionsAuditService {
  constructor(
    private readonly requestDb: RequestDb,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /** `GET v1/admin/redemptions`. */
  async list(query: RedemptionsQuery): Promise<AuditPage<AuditRedemptionRow>> {
    const demo = realOnly(sql`b.demo`, query.includeDemo);
    const business = query.businessId ? sql`AND r.business_id = ${query.businessId}` : sql``;
    let where;
    if (query.codeId) {
      where = sql`r.benefit_code_id = ${query.codeId} ${business} ${demo}`;
    } else {
      const { from, to } = monthBounds(query.month ?? costaRicaDate(new Date()).slice(0, 7));
      where = sql`r.created_at >= ${from} AND r.created_at < ${to} ${business} ${demo}`;
    }
    const { rows } = await this.tx.execute<RedemptionRecord>(sql`
      SELECT ${REDEMPTION_COLUMNS} ${FROM_REDEMPTIONS}
       WHERE ${where}
       ORDER BY r.created_at DESC, r.id
       LIMIT ${ADMIN_AUDIT_PAGE_SIZE + 1} OFFSET ${(query.page - 1) * ADMIN_AUDIT_PAGE_SIZE}
    `);
    return {
      items: rows
        .slice(0, ADMIN_AUDIT_PAGE_SIZE)
        .map((row) => this.toRow(row, query.codeId !== undefined)),
      page: query.page,
      hasMore: rows.length > ADMIN_AUDIT_PAGE_SIZE,
      counts: await auditCounts(this.tx, query.includeDemo),
    };
  }

  /** `GET v1/admin/redemptions/:id`. */
  async detail(redemptionId: string): Promise<AuditRedemptionDetail> {
    const row = await this.record(redemptionId);
    const [{ rows: items }, names, owners] = await Promise.all([
      this.tx.execute<{ name: string; points: number }>(sql`
        SELECT name, points FROM redemption_item
         WHERE redemption_id = ${redemptionId}
         ORDER BY name, id
      `),
      staffNames(this.handle.db, [row.reversed_by]),
      businessOwnerAddresses(this.handle.db, [row.business_id]),
    ]);
    return {
      ...this.toRow(row, false),
      items: items.map((item) => ({ name: item.name, points: Number(item.points) })),
      reversal:
        row.reversed_at && row.reversal_reason !== null
          ? {
              reason: row.reversal_reason,
              by: row.reversed_by ? (names.get(row.reversed_by) ?? null) : null,
              at: iso(row.reversed_at),
            }
          : null,
      businessContact: (owners.get(row.business_id) ?? []).length > 0,
    };
  }

  /** The redemption with its business and reversal, or 404. */
  async record(redemptionId: string): Promise<RedemptionRecord> {
    const { rows } = await this.tx.execute<RedemptionRecord>(sql`
      SELECT ${REDEMPTION_COLUMNS} ${FROM_REDEMPTIONS} WHERE r.id = ${redemptionId}
    `);
    if (!rows[0]) throw new ApiProblem(404, "not_found");
    return rows[0];
  }

  private toRow(row: RedemptionRecord, fullCode: boolean): AuditRedemptionRow {
    return {
      id: row.id,
      business: {
        id: row.business_id,
        name: row.business_name,
        status: row.business_status,
        demo: row.business_demo,
      },
      code: {
        codeId: row.benefit_code_id,
        masked: fullCode ? row.code : maskBenefitCode(row.code),
      },
      points: Number(row.points),
      createdAt: iso(row.created_at),
      reversed: row.reversed_at !== null,
    };
  }
}
