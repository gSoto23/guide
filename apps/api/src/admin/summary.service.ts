import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { AdminSummary, AuditBusinessRef } from "@guidesk/contracts";
import { costaRicaDate, previousMonthOf } from "@guidesk/domain";
import { RequestDb } from "../database/request-db.js";
import { auditCounts, monthBounds, notRegistering, realOnly } from "./audit-reads.js";

/** «Ventas por comercio» shows this many bars, then «Otros N comercios» (FR-005). */
const TOP_BUSINESSES = 4;
/** The month selector: this month and the previous 12 (FR-002). */
const SELECTOR_MONTHS = 13;

/**
 * «Resumen» (A1; spec 033 US1, FR-001 to FR-007): the month of the network by the purchases'
 * device time in Costa Rica, live purchases only, and what waits for staff now (research R7).
 */
@Injectable()
export class SummaryService {
  constructor(private readonly requestDb: RequestDb) {}

  private get tx() {
    return this.requestDb.current();
  }

  async read(month: string | undefined, includeDemo: boolean): Promise<AdminSummary> {
    const today = costaRicaDate(new Date());
    const current = today.slice(0, 7);
    const months = [current];
    while (months.length < SELECTOR_MONTHS) months.push(previousMonthOf(months.at(-1)!));
    const theMonth = month ?? current;
    const { from, to } = monthBounds(theMonth);
    const inMonth = sql`p.cancelled_at IS NULL AND p.device_time >= ${from} AND p.device_time < ${to}
      ${realOnly(sql`p.demo`, includeDemo)}`;

    const { rows: totals } = await this.tx.execute<{
      purchases: number;
      sales: number;
      host: number;
      guidesk: number;
    }>(sql`
      SELECT count(*)::integer AS purchases,
             coalesce(sum(p.total_crc), 0)::bigint AS sales,
             coalesce(sum(p.host_commission_crc), 0)::bigint AS host,
             coalesce(sum(p.guidesk_commission_crc), 0)::bigint AS guidesk
        FROM purchase p WHERE ${inMonth}
    `);
    const { rows: byBusiness } = await this.tx.execute<{
      id: string;
      name: string;
      status: AuditBusinessRef["status"];
      demo: boolean;
      sales: number;
    }>(sql`
      SELECT b.id, b.name, b.status, b.demo, sum(p.total_crc)::bigint AS sales
        FROM purchase p JOIN business b ON b.id = p.business_id
       WHERE ${inMonth}
       GROUP BY b.id
       ORDER BY sales DESC, b.name
    `);
    const { rows: network } = await this.tx.execute<{ active: number; in_network: number }>(sql`
      SELECT count(*) FILTER (WHERE b.status = 'active')::integer AS active,
             count(*) FILTER (WHERE b.status <> 'out')::integer AS in_network
        FROM business b WHERE true ${realOnly(sql`b.demo`, includeDemo)}
    `);
    const { rows: overdue } = await this.tx.execute<{ count: number; total: number }>(sql`
      SELECT count(*)::integer AS count, coalesce(sum(s.total_crc), 0)::bigint AS total
        FROM business_statement s
       WHERE s.status = 'overdue' ${realOnly(sql`s.demo`, includeDemo)}
    `);
    const counts = await auditCounts(this.tx, includeDemo);
    const notRegisteringNow = await notRegistering(this.tx, includeDemo);

    const sum = totals[0]!;
    const top = byBusiness.slice(0, TOP_BUSINESSES);
    const rest = byBusiness.slice(TOP_BUSINESSES);
    return {
      month: theMonth,
      months,
      asOfDay: theMonth === current ? Number(today.slice(8, 10)) : null,
      tiles: {
        purchases: sum.purchases,
        salesCrc: Number(sum.sales),
        commissionCrc: Number(sum.host) + Number(sum.guidesk),
        businessesActive: network[0]!.active,
        businessesInNetwork: network[0]!.in_network,
      },
      pending: {
        overdue: { count: overdue[0]!.count, totalCrc: Number(overdue[0]!.total) },
        warnings: counts.warnings,
        invoices: { count: counts.invoices, flagged: counts.invoicesFlagged },
        missing: counts.missing,
        notRegistering: notRegisteringNow.length,
      },
      sales: {
        top: top.map((row) => ({
          business: { id: row.id, name: row.name, status: row.status, demo: row.demo },
          salesCrc: Number(row.sales),
        })),
        others:
          rest.length > 0
            ? {
                count: rest.length,
                salesCrc: rest.reduce((total, row) => total + Number(row.sales), 0),
              }
            : null,
      },
      split: { hostCrc: Number(sum.host), guideskCrc: Number(sum.guidesk) },
    };
  }
}
