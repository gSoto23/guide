import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { AnalyticsSummary } from "@guidesk/contracts";
import type { DbHandle } from "@guidesk/db";
import {
  DEFAULT_BUSINESS_TIME_ZONE,
  guestPaysCrc,
  periodBounds,
  type AnalyticsPeriod,
} from "@guidesk/domain";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";

const TOP_BUSINESSES = 5;

/**
 * «Red de comercios» in H13 (spec 032c research R4). Purchases are a business's records, so
 * workspace members have no grant on them (migration 0052): they are read with the system handle,
 * always filtered by the workspace, as Inicio's month card and Ganancias read them. Earnings are
 * the workspace's own rows, read in the request's transaction (owner and admin only under RLS),
 * and only when the caller may see them. Days are Costa Rica days, the network's.
 */
@Injectable()
export class NetworkAnalyticsReader {
  constructor(
    private readonly requestDb: RequestDb,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  async read(
    workspaceId: string,
    days: AnalyticsPeriod,
    propertyId: string | undefined,
    options: { earnings: boolean },
  ): Promise<{
    totals: AnalyticsSummary["network"];
    topBusinesses: AnalyticsSummary["topBusinesses"];
  }> {
    const zone = DEFAULT_BUSINESS_TIME_ZONE;
    const { from, today } = periodBounds(days, zone);
    const start = sql`(${from}::date::timestamp AT TIME ZONE ${zone})`;
    const end = sql`((${today}::date + 1)::timestamp AT TIME ZONE ${zone})`;

    // A purchase belongs to a house through the stay its benefit code was given for.
    const { rows } = await this.handle.db.execute<{
      total_crc: number;
      guest_discount_bp: number;
      business_id: string;
      business_name: string;
    }>(sql`
      SELECT pu.total_crc, pu.guest_discount_bp, b.id AS business_id, b.name AS business_name
        FROM purchase pu
        JOIN business b ON b.id = pu.business_id
        ${propertyId ? sql`JOIN benefit_code bc ON bc.id = pu.benefit_code_id JOIN stay s ON s.id = bc.stay_id` : sql``}
       WHERE pu.workspace_id = ${workspaceId}
         ${propertyId ? sql`AND s.property_id = ${propertyId}` : sql``}
         AND pu.cancelled_at IS NULL
         AND pu.received_at >= ${start} AND pu.received_at < ${end}`);

    let salesCrc = 0;
    let savedCrc = 0;
    const byBusiness = new Map<string, { name: string; purchases: number }>();
    for (const row of rows) {
      salesCrc += row.total_crc;
      savedCrc += row.total_crc - guestPaysCrc(row.total_crc, row.guest_discount_bp);
      const entry = byBusiness.get(row.business_id) ?? { name: row.business_name, purchases: 0 };
      entry.purchases += 1;
      byBusiness.set(row.business_id, entry);
    }
    const topBusinesses = [...byBusiness.entries()]
      .map(([businessId, entry]) => ({ businessId, ...entry }))
      .sort((a, b) => b.purchases - a.purchases || a.name.localeCompare(b.name))
      .slice(0, TOP_BUSINESSES);

    const totals: AnalyticsSummary["network"] = { purchases: rows.length, salesCrc, savedCrc };
    if (options.earnings) {
      // Corrections count in the period they were earned, even for an earlier purchase.
      const { rows: earned } = await this.requestDb.current().execute<{ crc: string | null }>(sql`
        SELECT sum(amount_crc)::bigint AS crc
          FROM host_earning
         WHERE workspace_id = ${workspaceId}
           ${propertyId ? sql`AND property_id = ${propertyId}` : sql``}
           AND earned_at >= ${start} AND earned_at < ${end}`);
      totals.earningsCrc = Number(earned[0]?.crc ?? 0);
    }
    return { totals, topBusinesses };
  }
}
