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
 * the phone's time and its redemptions, in the business's time zone. Estado is the Dueño's only,
 * and it shows the month's total to pay: the stored commission of each purchase (ADR-0012) minus
 * the shop's credits, with no commission, credit or rate on any line (founder decision,
 * 2026-12-10). Spec 031 issues real statements; until then the figures say they are computed.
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

  /** `GET …/statement?month=` (Dueño only): the running month, or a past one. */
  async statement(caller: ProviderCaller, month?: string): Promise<ProviderStatement> {
    // A Caja never reaches an amount owed (founder decision, 2026-12-10).
    if (caller.role !== "owner") throw new ApiProblem(404, "not_found");
    const timeZone = await this.timeZoneOf(caller.businessId);
    const current = todayIn(timeZone).slice(0, 7);
    const theMonth = month ?? current;
    // Nobody sees a month that has not started.
    if (theMonth > current) throw new ApiProblem(404, "not_found");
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
    const commissionCrc = purchases.reduce(
      (sum, row) => sum + row.guideskCommissionCrc + row.hostCommissionCrc,
      0,
    );
    const creditsCrc = redemptions.reduce((sum, row) => sum + row.costCrc, 0);
    return {
      month: theMonth,
      current: theMonth === current,
      computed: true,
      purchases: purchases.map((row) => ({
        purchaseId: row.purchaseId,
        deviceTime: row.deviceTime.toISOString(),
        code: row.code,
        totalCrc: row.totalCrc,
        hasInvoice: row.photoStatus === "ready",
      })),
      redemptions: redemptions.map((row) => ({
        redemptionId: row.redemptionId,
        createdAt: row.createdAt.toISOString(),
        points: row.points,
      })),
      totals: {
        count: purchases.length,
        salesCrc: purchases.reduce((sum, row) => sum + row.totalCrc, 0),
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
      months: rows.map((row) => ({
        month: row.month,
        count: Number(row.count),
        totalCrc: Number(row.commission_crc) - Number(row.credits_crc),
      })),
    };
  }

  private async timeZoneOf(businessId: string): Promise<string> {
    const { rows } = await this.tx.execute<{ country: string }>(
      sql`SELECT country::text AS country FROM business WHERE id = ${businessId}`,
    );
    return businessTimeZone(rows[0]?.country ?? "CR");
  }
}
