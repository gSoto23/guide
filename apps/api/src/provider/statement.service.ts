import { Inject, Injectable } from "@nestjs/common";
import { and, asc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import type { ProviderStatement, ProviderStatementMonths } from "@guidesk/contracts";
import { invoicePhoto, purchase, redemption } from "@guidesk/db";
import { businessTimeZone, todayIn, zonedTimeToInstant } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { RequestDb } from "../database/request-db.js";
import type { ProviderCaller } from "./caller.js";

/** The month after `YYYY-MM`. */
function nextMonth(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  return monthNumber === 12
    ? `${year + 1}-01`
    : `${year}-${String(monthNumber + 1).padStart(2, "0")}`;
}

/**
 * Estado de cuenta (spec 029 US6: FR-033 to FR-036, research R11): the month's live purchases by
 * the phone's time and its redemptions, in the business's time zone, with the stored commission of
 * each purchase (ADR-0012) and the shop's credits. Past months are the Dueño's (Q7, AC-SEC-002).
 * Spec 031 issues real statements; until then the figures say they are computed.
 */
@Injectable()
export class ProviderStatementService {
  constructor(
    private readonly requestDb: RequestDb,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /** `GET …/statement?month=`: the running month for both roles, another month for the Dueño. */
  async statement(caller: ProviderCaller, month?: string): Promise<ProviderStatement> {
    const timeZone = await this.timeZoneOf(caller.businessId);
    const current = todayIn(timeZone).slice(0, 7);
    const theMonth = month ?? current;
    // A Caja sees the running month only; nobody sees a month that has not started.
    if (theMonth > current || (theMonth !== current && caller.role !== "owner")) {
      throw new ApiProblem(404, "not_found");
    }
    const from = zonedTimeToInstant(`${theMonth}-01`, "00:00", timeZone);
    const to = zonedTimeToInstant(`${nextMonth(theMonth)}-01`, "00:00", timeZone);
    const purchases = await this.tx
      .select({
        purchaseId: purchase.id,
        deviceTime: purchase.deviceTime,
        code: purchase.code,
        totalCrc: purchase.totalCrc,
        guideskCommissionCrc: purchase.guideskCommissionCrc,
        hostCommissionCrc: purchase.hostCommissionCrc,
        photoStatus: invoicePhoto.status,
      })
      .from(purchase)
      .leftJoin(invoicePhoto, eq(invoicePhoto.id, purchase.invoicePhotoId))
      .where(
        and(
          eq(purchase.businessId, caller.businessId),
          isNull(purchase.cancelledAt),
          gte(purchase.deviceTime, from),
          lt(purchase.deviceTime, to),
        ),
      )
      .orderBy(asc(purchase.deviceTime), asc(purchase.id));
    const redemptions = await this.tx
      .select({
        redemptionId: redemption.id,
        createdAt: redemption.createdAt,
        points: redemption.points,
        costCrc: redemption.costCrc,
      })
      .from(redemption)
      .where(
        and(
          eq(redemption.businessId, caller.businessId),
          gte(redemption.createdAt, from),
          lt(redemption.createdAt, to),
        ),
      )
      .orderBy(asc(redemption.createdAt), asc(redemption.id));
    const lines = purchases.map((row) => ({
      purchaseId: row.purchaseId,
      deviceTime: row.deviceTime.toISOString(),
      code: row.code,
      totalCrc: row.totalCrc,
      commissionCrc: row.guideskCommissionCrc + row.hostCommissionCrc,
      hasInvoice: row.photoStatus === "ready",
    }));
    const commissionCrc = lines.reduce((sum, line) => sum + line.commissionCrc, 0);
    const creditsCrc = redemptions.reduce((sum, row) => sum + row.costCrc, 0);
    return {
      month: theMonth,
      current: theMonth === current,
      computed: true,
      purchases: lines,
      redemptions: redemptions.map((row) => ({
        redemptionId: row.redemptionId,
        createdAt: row.createdAt.toISOString(),
        points: row.points,
        costCrc: row.costCrc,
      })),
      totals: {
        count: lines.length,
        salesCrc: lines.reduce((sum, line) => sum + line.totalCrc, 0),
        commissionCrc,
        creditsCrc,
        totalCrc: commissionCrc - creditsCrc,
      },
      contactEmail: this.config.PLAN_CONTACT_EMAIL ?? null,
    };
  }

  /**
   * `GET …/statement/months` (Dueño only): «Meses anteriores», the past months with activity,
   * newest first, at most 24. The running month is the Estado itself.
   */
  async months(caller: ProviderCaller): Promise<ProviderStatementMonths> {
    if (caller.role !== "owner") throw new ApiProblem(404, "not_found");
    const timeZone = await this.timeZoneOf(caller.businessId);
    const current = todayIn(timeZone).slice(0, 7);
    const { rows } = await this.tx.execute<{
      month: string;
      count: string;
      commission_crc: string;
      credits_crc: string;
    }>(sql`
      SELECT month, sum(count) AS count, sum(commission_crc) AS commission_crc,
        sum(credits_crc) AS credits_crc
      FROM (
        SELECT to_char(p.device_time AT TIME ZONE ${timeZone}, 'YYYY-MM') AS month,
          count(*) AS count, sum(p.guidesk_commission_crc + p.host_commission_crc) AS commission_crc,
          0 AS credits_crc
        FROM purchase p
        WHERE p.business_id = ${caller.businessId} AND p.cancelled_at IS NULL
        GROUP BY 1
        UNION ALL
        SELECT to_char(r.created_at AT TIME ZONE ${timeZone}, 'YYYY-MM'), 0, 0, sum(r.cost_crc)
        FROM redemption r
        WHERE r.business_id = ${caller.businessId}
        GROUP BY 1
      ) activity
      GROUP BY month
      HAVING month < ${current}
      ORDER BY month DESC
      LIMIT 24
    `);
    return {
      months: rows.map((row) => {
        const commissionCrc = Number(row.commission_crc);
        const creditsCrc = Number(row.credits_crc);
        return {
          month: row.month,
          count: Number(row.count),
          commissionCrc,
          creditsCrc,
          totalCrc: commissionCrc - creditsCrc,
        };
      }),
    };
  }

  private async timeZoneOf(businessId: string): Promise<string> {
    const { rows } = await this.tx.execute<{ country: string }>(
      sql`SELECT country::text AS country FROM business WHERE id = ${businessId}`,
    );
    return businessTimeZone(rows[0]?.country ?? "CR");
  }
}
