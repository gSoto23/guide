import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type {
  ProviderIssuedStatement,
  ProviderStatement,
  ProviderStatementAdjustment,
  ProviderStatementMonths,
  ProviderStatementPurchase,
} from "@guidesk/contracts";
import { statementSources } from "@guidesk/db";
import {
  businessTimeZone,
  costaRicaDate,
  nextMonthOf,
  statementLines,
  statementStatusOn,
  todayIn,
  zonedTimeToInstant,
} from "@guidesk/domain";
import type { StatementLineDraft } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { RequestDb } from "../database/request-db.js";
import type { ProviderCaller } from "./caller.js";

type IssuedRow = {
  id: string;
  month: string;
  status: ProviderIssuedStatement["status"];
  due_on: string;
  paid_on: string | null;
  paid_method: ProviderIssuedStatement["paidMethod"];
  invoice_reference: string;
  purchases_count: number;
  sales_crc: number;
  total_crc: number;
};

/**
 * How a month's total comes out (spec 039, the founder's mockups of 2026-12-21): the commission of
 * its purchases and adjustments, the rate when they all had one, the souvenirs' credits and the
 * credits given back. The sums of the lines, so the total is the statement's own.
 */
function breakdownOf(
  lines: readonly Pick<StatementLineDraft, "kind" | "amountCrc">[],
  rates: readonly number[],
) {
  const sum = (kinds: readonly StatementLineDraft["kind"][]) =>
    lines.reduce((total, line) => (kinds.includes(line.kind) ? total + line.amountCrc : total), 0);
  const distinct = new Set(rates);
  return {
    commissionCrc: sum(["purchase", "adjustment"]),
    commissionBp: distinct.size === 1 ? [...distinct][0]! : null,
    creditsCount: lines.filter((line) => line.kind === "credit").length,
    creditsCrc: sum(["credit"]),
    reversalsCrc: sum(["reversal"]),
  };
}

/** Overdue past its due day in Costa Rica, as Guidesk's «Cobros» reads it (spec 039 review). */
function issuedOf(row: IssuedRow): ProviderIssuedStatement {
  return {
    status: statementStatusOn(
      { status: row.status, totalCrc: Number(row.total_crc), dueOn: row.due_on },
      costaRicaDate(new Date()),
    ),
    dueOn: row.due_on,
    paidOn: row.paid_on,
    paidMethod: row.paid_method,
    invoiceReference: row.invoice_reference,
  };
}

/**
 * Estado de cuenta (spec 029 US6, spec 031 US1: FR-008 to FR-010), the Dueño's only. The running
 * month is what its statement would hold now, from the same query and line rule as the month close
 * (research D1, D14): this month's purchases, earlier purchases that arrived late or changed after
 * their close, and the shop's credits by count. A closed month is its issued statement. The Dueño
 * sees each purchase's commission, the rate and the credits (founder decision, 2026-12-21, spec 039
 * FR-081, replacing the 2026-12-10 «Solo el total a pagar del mes»); Guidesk's and the host's parts
 * never reach the panel, and a Caja still gets 404.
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

  /** `GET …/statement?month=` (Dueño only): the running month, or a closed one. */
  async statement(caller: ProviderCaller, month?: string): Promise<ProviderStatement> {
    // A Caja never reaches an amount owed (founder decision, 2026-12-10).
    if (caller.role !== "owner") throw new ApiProblem(404, "not_found");
    const timeZone = await this.timeZoneOf(caller.businessId);
    const current = todayIn(timeZone).slice(0, 7);
    const theMonth = month ?? current;
    // Nobody sees a month that has not started.
    if (theMonth > current) throw new ApiProblem(404, "not_found");
    if (theMonth < current) return this.closed(caller.businessId, theMonth);
    const monthEnd = zonedTimeToInstant(`${nextMonthOf(current)}-01`, "00:00", timeZone);
    const sources = await statementSources(this.tx, caller.businessId, monthEnd, timeZone);
    const draft = statementLines(
      current,
      sources.purchases,
      sources.redemptions,
      sources.reversals,
    );
    const byId = new Map(sources.purchases.map((row) => [row.purchaseId, row]));
    const shown = (purchaseId: string, commissionCrc: number): ProviderStatementPurchase => {
      const row = byId.get(purchaseId)!;
      return {
        purchaseId,
        deviceTime: row.deviceTime.toISOString(),
        code: row.code,
        totalCrc: row.totalCrc,
        commissionCrc,
        hasInvoice: row.hasInvoice,
        hasPhoto: row.hasPhoto,
      };
    };
    const redeemed = new Set(
      draft.lines.flatMap((line) => (line.kind === "credit" ? [line.redemptionId] : [])),
    );
    return {
      month: current,
      current: true,
      purchases: newestFirst(
        draft.lines.flatMap((line) =>
          line.kind === "purchase" ? [shown(line.purchaseId, line.amountCrc)] : [],
        ),
      ),
      adjustments: draft.lines.flatMap((line) =>
        line.kind === "adjustment"
          ? [
              {
                ...shown(line.purchaseId, line.amountCrc),
                madeMonth: line.madeMonth,
                note: line.note,
                cancelled: !byId.get(line.purchaseId)!.live,
              },
            ]
          : [],
      ),
      redemptions: sources.redemptions
        .filter((row) => redeemed.has(row.redemptionId))
        .map((row) => ({
          redemptionId: row.redemptionId,
          createdAt: row.createdAt.toISOString(),
          points: row.points,
        })),
      // Spec 033b FR-018: a credit Guidesk gives back, without an amount like the redemptions.
      reversals: sources.reversals.map((row) => ({
        redemptionId: row.redemptionId,
        createdAt: row.createdAt.toISOString(),
        points: row.points,
        madeMonth: row.madeMonth,
      })),
      totals: {
        count: draft.purchasesCount,
        salesCrc: draft.salesCrc,
        ...breakdownOf(
          draft.lines,
          draft.lines.flatMap((line) =>
            line.kind === "purchase" || line.kind === "adjustment"
              ? [byId.get(line.purchaseId)!.commissionBp]
              : [],
          ),
        ),
        totalCrc: draft.totalCrc,
      },
      issued: null,
      contactEmail: this.config.PLAN_CONTACT_EMAIL ?? null,
    };
  }

  /** A closed month: its issued statement and lines; a month without one has nothing to show. */
  private async closed(businessId: string, month: string): Promise<ProviderStatement> {
    const { rows } = await this.tx.execute<IssuedRow>(sql`
      SELECT id, month, status, due_on::text AS due_on, paid_on::text AS paid_on, paid_method,
        invoice_reference, purchases_count, sales_crc, total_crc
      FROM business_statement WHERE business_id = ${businessId} AND month = ${month}
    `);
    const statement = rows[0];
    if (!statement) throw new ApiProblem(404, "not_found");
    const { rows: lines } = await this.tx.execute<{
      kind: "purchase" | "adjustment" | "credit" | "reversal";
      note: "late" | "correction" | null;
      made_month: string | null;
      purchase_id: string | null;
      redemption_id: string | null;
      amount_crc: number | string;
      device_time: Date | string | null;
      code: string | null;
      total_crc: number | null;
      commission_bp: number | null;
      cancelled: boolean | null;
      has_invoice: boolean | null;
      has_photo: boolean | null;
      created_at: Date | string | null;
      points: number | null;
    }>(sql`
      SELECT l.kind, l.note, l.made_month, l.purchase_id, l.redemption_id, l.amount_crc,
        p.device_time, p.code, p.total_crc,
        p.guidesk_commission_bp + p.host_commission_bp AS commission_bp,
        p.cancelled_at IS NOT NULL AS cancelled, ph.status = 'ready' AS has_invoice,
        p.invoice_photo_id IS NOT NULL AS has_photo, r.created_at, r.points
      FROM business_statement_line l
      LEFT JOIN purchase p ON p.id = l.purchase_id
      LEFT JOIN invoice_photo ph ON ph.id = p.invoice_photo_id
      LEFT JOIN redemption r ON r.id = l.redemption_id
      WHERE l.statement_id = ${statement.id}
      ORDER BY coalesce(p.device_time, r.created_at), l.id
    `);
    const shown = (line: (typeof lines)[number]): ProviderStatementPurchase => ({
      purchaseId: line.purchase_id!,
      deviceTime: new Date(line.device_time!).toISOString(),
      code: line.code!,
      totalCrc: Number(line.total_crc),
      commissionCrc: Number(line.amount_crc),
      hasInvoice: line.has_invoice === true,
      hasPhoto: line.has_photo === true,
    });
    const billed = lines.filter((line) => line.kind === "purchase" || line.kind === "adjustment");
    return {
      month,
      current: false,
      purchases: newestFirst(lines.filter((line) => line.kind === "purchase").map(shown)),
      adjustments: lines
        .filter((line) => line.kind === "adjustment")
        .map((line): ProviderStatementAdjustment => ({
          ...shown(line),
          madeMonth: line.made_month!,
          note: line.note!,
          cancelled: line.cancelled === true,
        })),
      redemptions: lines
        .filter((line) => line.kind === "credit")
        .map((line) => ({
          redemptionId: line.redemption_id!,
          createdAt: new Date(line.created_at!).toISOString(),
          points: Number(line.points),
        })),
      reversals: lines
        .filter((line) => line.kind === "reversal")
        .map((line) => ({
          redemptionId: line.redemption_id!,
          createdAt: new Date(line.created_at!).toISOString(),
          points: Number(line.points),
          madeMonth: line.made_month!,
        })),
      totals: {
        count: Number(statement.purchases_count),
        salesCrc: Number(statement.sales_crc),
        ...breakdownOf(
          lines.map((line) => ({ kind: line.kind, amountCrc: Number(line.amount_crc) })),
          billed.map((line) => Number(line.commission_bp)),
        ),
        totalCrc: Number(statement.total_crc),
      },
      issued: issuedOf(statement),
      contactEmail: this.config.PLAN_CONTACT_EMAIL ?? null,
    };
  }

  /** `GET …/statement/months` (Dueño only): «Meses anteriores», issued statements, newest first. */
  async months(caller: ProviderCaller): Promise<ProviderStatementMonths> {
    if (caller.role !== "owner") throw new ApiProblem(404, "not_found");
    const { rows } = await this.tx.execute<IssuedRow>(sql`
      SELECT id, month, status, due_on::text AS due_on, paid_on::text AS paid_on, paid_method,
        invoice_reference, purchases_count, sales_crc, total_crc
      FROM business_statement WHERE business_id = ${caller.businessId}
      ORDER BY month DESC
      LIMIT 24
    `);
    return {
      statements: rows.map((row) => ({
        month: row.month,
        purchasesCount: Number(row.purchases_count),
        totalCrc: Number(row.total_crc),
        ...issuedOf(row),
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

/**
 * The month's purchases newest first, as drawn and as «Compras» lists them (spec 039 FR-111). The
 * lines come oldest first; reversing before the stable sort keeps a tie newest-added first.
 */
function newestFirst(purchases: ProviderStatementPurchase[]): ProviderStatementPurchase[] {
  return [...purchases].reverse().sort((a, b) => b.deviceTime.localeCompare(a.deviceTime));
}
