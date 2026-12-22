import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type {
  AdminBadges,
  AdminSummary,
  AuditBusinessRef,
  AuditWarningRow,
} from "@guidesk/contracts";
import { accountCounts, declinedAccounts, type DbHandle } from "@guidesk/db";
import { costaRicaDate, previousMonthOf } from "@guidesk/domain";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { lateStatements } from "./collections.service.js";
import {
  AWAY_FROM_BUSINESS,
  auditCounts,
  monthBounds,
  notRegistering,
  TO_REVIEW,
  warningDetail,
} from "./audit-reads.js";

/**
 * «Ventas por comercio» shows this many bars, then «Otros N comercios» (FR-005); five when the
 * fifth is the only one left (spec 039 review).
 */
const TOP_BUSINESSES = 4;
/** The month selector: this month and the previous 12 (FR-002). */
const SELECTOR_MONTHS = 13;
/** «Bosque Nuboso Tours y Soda La Ceiba»: the overdue businesses named under the count. */
const OVERDUE_NAMED = 2;

/**
 * «Resumen» (A1; spec 033 US1, FR-001 to FR-007): the month of the network by the purchases'
 * device time in Costa Rica, live purchases only, and what waits for staff now (research R7).
 */
@Injectable()
export class SummaryService {
  constructor(
    private readonly requestDb: RequestDb,
    // Staff are not members of the workspaces: accounts are read on the owner handle, as
    // «Cuentas» does (spec 027 US6).
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  async read(month: string | undefined): Promise<AdminSummary> {
    const today = costaRicaDate(new Date());
    const current = today.slice(0, 7);
    const months = [current];
    while (months.length < SELECTOR_MONTHS) months.push(previousMonthOf(months.at(-1)!));
    const theMonth = month ?? current;
    const { from, to } = monthBounds(theMonth);
    const inMonth = sql`p.cancelled_at IS NULL AND p.device_time >= ${from} AND p.device_time < ${to}`;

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
      sales: number;
    }>(sql`
      SELECT b.id, b.name, b.status, sum(p.total_crc)::bigint AS sales
        FROM purchase p JOIN business b ON b.id = p.business_id
       WHERE ${inMonth}
       GROUP BY b.id
       ORDER BY sales DESC, b.name
    `);
    // Spec 039: incomplete as `missingBusinessData` says: no pin, no offer in force, no photo.
    const { rows: network } = await this.tx.execute<{
      active: number;
      in_network: number;
      warned: number;
      incomplete: number;
    }>(sql`
      SELECT count(*) FILTER (WHERE b.status = 'active')::integer AS active,
             count(*) FILTER (WHERE b.status <> 'out')::integer AS in_network,
             count(*) FILTER (WHERE b.status = 'warned')::integer AS warned,
             count(*) FILTER (WHERE b.status = 'active' AND (b.latitude IS NULL
               OR NOT EXISTS (SELECT 1 FROM business_offer o
                               WHERE o.business_id = b.id AND o.valid_from <= clock_timestamp())
               OR NOT EXISTS (SELECT 1 FROM network_image i
                               WHERE i.business_id = b.id AND i.status = 'ready')))::integer
               AS incomplete
        FROM business b
    `);
    // Spec 039 review: overdue by its due day, as «Cobros» reads it, not only once the hourly
    // collections tick has marked it; `month` is the oldest one's, where «Ver cobros» opens.
    // Spec 039 FR-109: each business is named once, by its oldest late statement; the count and
    // the total stay per statement.
    const { rows: overdue } = await this.tx.execute<{
      count: number;
      business_count: number;
      total: number;
      names: string[] | null;
      month: string | null;
    }>(sql`
      WITH late AS (
        SELECT s.business_id, s.total_crc, s.month, s.due_on, b.name
          FROM business_statement s JOIN business b ON b.id = s.business_id
         WHERE ${lateStatements(today)}
      ), late_business AS (
        SELECT name, min(due_on) AS first_due FROM late GROUP BY business_id, name
      )
      SELECT (SELECT count(*)::integer FROM late) AS count,
             (SELECT count(*)::integer FROM late_business) AS business_count,
             (SELECT coalesce(sum(total_crc), 0)::bigint FROM late) AS total,
             (SELECT array_agg(name ORDER BY first_due, name)
                FROM (SELECT name, first_due FROM late_business
                       ORDER BY first_due, name LIMIT ${OVERDUE_NAMED}) named) AS names,
             (SELECT min(month) FROM late) AS month
    `);
    const counts = await auditCounts(this.tx);
    const notRegisteringNow = await notRegistering(this.tx);
    const { rows: away } = await this.tx.execute<{ count: number }>(sql`
      SELECT count(*)::integer AS count
        FROM purchase p JOIN business b ON b.id = p.business_id
        LEFT JOIN purchase_review r ON r.purchase_id = p.id
       WHERE ${TO_REVIEW} AND ${AWAY_FROM_BUSINESS}
    `);
    const { rows: warnings } = await this.tx.execute<{
      rule: AuditWarningRow["rule"];
      detail: Record<string, unknown>;
    }>(sql`
      SELECT w.rule, w.detail FROM audit_warning w JOIN business b ON b.id = w.business_id
       WHERE w.status = 'open'
       ORDER BY w.created_at DESC, w.id LIMIT 1
    `);
    const { rows: reports } = await this.tx.execute<{ name: string; amount: number }>(sql`
      SELECT b.name, m.approx_amount_crc AS amount
        FROM missing_purchase_report m JOIN business b ON b.id = m.business_id
       WHERE m.status = 'pending'
       ORDER BY m.created_at, m.id LIMIT 1
    `);
    const hosts = await accountCounts(this.handle.db);
    const declined = await declinedAccounts(this.handle.db);

    const sum = totals[0]!;
    // Spec 039 review: one business left over is named, not grouped as «Otro comercio».
    const named = byBusiness.length === TOP_BUSINESSES + 1 ? byBusiness.length : TOP_BUSINESSES;
    const top = byBusiness.slice(0, named);
    const rest = byBusiness.slice(named);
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
        businessesWarned: network[0]!.warned,
        businessesIncomplete: network[0]!.incomplete,
        hostAccounts: hosts.accounts,
        hostProperties: hosts.properties,
      },
      pending: {
        overdue: {
          count: overdue[0]!.count,
          businessCount: overdue[0]!.business_count,
          totalCrc: Number(overdue[0]!.total),
          businesses: overdue[0]!.names ?? [],
          month: overdue[0]!.month,
        },
        warnings: counts.warnings,
        latestWarning: warnings[0]
          ? { rule: warnings[0].rule, detail: warningDetail(warnings[0].detail) }
          : null,
        invoices: {
          count: counts.invoices,
          flagged: counts.invoicesFlagged,
          away: away[0]!.count,
        },
        missing: counts.missing,
        oldestMissing: reports[0]
          ? { business: reports[0].name, approxAmountCrc: Number(reports[0].amount) }
          : null,
        notRegistering: notRegisteringNow.length,
        cardFailed: declined,
      },
      sales: {
        top: top.map((row) => ({
          business: { id: row.id, name: row.name, status: row.status },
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

  /** Spec 039: the menu's counts as of now: what «Compras», «Cobros» and «Cuentas» hold to do. */
  async badges(): Promise<AdminBadges> {
    const counts = await auditCounts(this.tx);
    const { rows } = await this.tx.execute<{ count: number }>(sql`
      SELECT count(*)::integer AS count FROM business_statement s
       WHERE ${lateStatements(costaRicaDate(new Date()))}
    `);
    const declined = await declinedAccounts(this.handle.db);
    return {
      purchases: counts.invoices + counts.warnings + counts.missing,
      collections: rows[0]!.count,
      accounts: declined.count,
    };
  }
}
