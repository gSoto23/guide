import {
  businessStatement,
  businessStatementLine,
  statementSources,
  type Database,
} from "@guidesk/db";
import {
  JOB_QUEUES,
  businessTimeZone,
  nextMonthOf,
  previousMonthOf,
  simulatedInvoiceReference,
  statementDueOn,
  statementLines,
  todayIn,
  zonedTimeToInstant,
} from "@guidesk/domain";
import { renderStatementIssued } from "@guidesk/emails";
import { sql } from "drizzle-orm";
import { businessOwners, day, money, monthLabel, type QueueEmail } from "./money-emails.js";
import { runInJobSpan, type JobSpanDeps } from "./span.js";

/**
 * Month close (spec 031 US1, FR-001 to FR-010, research D1–D4). Every hour the tick finds the
 * businesses whose past month has ended in their time zone (from 02:00 on day 1) and still has
 * something to bill, and queues one close per business and month. The close inserts the statement
 * and its lines in one transaction; a rerun finds the statement and changes nothing. The owners'
 * emails are queued in that transaction, so a crash leaves neither (review S3 of PR #97).
 */
export const STATEMENT_CLOSE_TICK_CRON = "5 * * * *";
/** The hour of day 1, in the business's zone, from which its past month closes. */
const STATEMENT_CLOSE_HOUR = 2;

export interface StatementCloseJob {
  businessId: string;
  month: string;
}

export interface StatementCloseDeps {
  db: Database;
  queueEmail: QueueEmail;
  portalUrl: string;
  /** Guidesk's payment instructions per language (configuration; test text on staging). */
  instructions: { es: string; en: string };
  now?: () => Date;
  span?: JobSpanDeps;
}

export interface StatementCloseTickDeps {
  db: Database;
  enqueue: (job: StatementCloseJob) => Promise<void>;
  now?: () => Date;
  span?: JobSpanDeps;
}

/** The month a zone may close now: last month from 02:00 on day 1, else the one before. */
export function closableMonth(timeZone: string, now: Date): string {
  const today = todayIn(timeZone, now);
  const thisMonth = today.slice(0, 7);
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now),
  );
  const last = previousMonthOf(thisMonth);
  return today.endsWith("-01") && hour < STATEMENT_CLOSE_HOUR ? previousMonthOf(last) : last;
}

export async function runStatementCloseTick(deps: StatementCloseTickDeps): Promise<number> {
  const now = deps.now?.() ?? new Date();
  const { rows: countries } = await deps.db.execute<{ country: string }>(
    sql`SELECT DISTINCT country::text AS country FROM business`,
  );
  let queued = 0;
  for (const { country } of countries) {
    const timeZone = businessTimeZone(country);
    const month = closableMonth(timeZone, now);
    const monthEnd = zonedTimeToInstant(`${nextMonthOf(month)}-01`, "00:00", timeZone);
    // Something to bill: an unbilled live purchase, an uncredited redemption that was not reversed,
    // a corrected or cancelled purchase whose lines no longer add up to its commission (research
    // D1), or a credited redemption staff reversed since (spec 033b, research R3).
    // Demo businesses are never billed (spec 031b FR-016): the demo seeds their statements.
    const { rows } = await deps.db.execute<{ id: string }>(sql`
      SELECT b.id FROM business b
      WHERE b.country::text = ${country} AND NOT b.demo
        AND NOT EXISTS (SELECT 1 FROM business_statement s WHERE s.business_id = b.id AND s.month = ${month})
        AND (
          EXISTS (
            SELECT 1 FROM purchase p
            WHERE p.business_id = b.id AND p.device_time < ${monthEnd} AND p.cancelled_at IS NULL
              AND NOT EXISTS (SELECT 1 FROM business_statement_line l WHERE l.purchase_id = p.id)
          )
          OR EXISTS (
            SELECT 1 FROM redemption r
            WHERE r.business_id = b.id AND r.created_at < ${monthEnd}
              AND NOT EXISTS (SELECT 1 FROM business_statement_line l WHERE l.redemption_id = r.id)
              AND NOT EXISTS (SELECT 1 FROM redemption_reversal v WHERE v.redemption_id = r.id)
          )
          OR EXISTS (
            SELECT 1 FROM redemption r
            JOIN redemption_reversal v ON v.redemption_id = r.id
            WHERE r.business_id = b.id AND v.reversed_at < ${monthEnd}
              AND EXISTS (SELECT 1 FROM business_statement_line l
                WHERE l.redemption_id = r.id AND l.kind = 'credit')
              AND NOT EXISTS (SELECT 1 FROM business_statement_line l
                WHERE l.redemption_id = r.id AND l.kind = 'reversal')
          )
          OR EXISTS (
            SELECT 1 FROM purchase p
            WHERE p.business_id = b.id AND p.device_time < ${monthEnd}
              AND (p.corrected_at IS NOT NULL OR p.cancelled_at IS NOT NULL)
              AND EXISTS (SELECT 1 FROM business_statement_line l WHERE l.purchase_id = p.id)
              AND (SELECT sum(l.amount_crc) FROM business_statement_line l WHERE l.purchase_id = p.id)
                <> CASE WHEN p.cancelled_at IS NULL
                  THEN p.guidesk_commission_crc + p.host_commission_crc ELSE 0 END
          )
        )
    `);
    for (const row of rows) {
      await deps.enqueue({ businessId: row.id, month });
      queued += 1;
    }
  }
  return queued;
}

export type StatementCloseOutcome = "issued" | "exists" | "empty";

export async function runStatementClose(
  deps: StatementCloseDeps,
  job: StatementCloseJob,
): Promise<StatementCloseOutcome> {
  const now = deps.now?.() ?? new Date();
  const issued = await deps.db.transaction(async (tx) => {
    // The business row lock orders two closes of the same business (research D3). NO KEY UPDATE
    // lets purchases keep referencing the business meanwhile (review NIT 9).
    const { rows } = await tx.execute<{ country: string; name: string; demo: boolean }>(
      sql`SELECT country::text AS country, name, demo FROM business
        WHERE id = ${job.businessId} FOR NO KEY UPDATE`,
    );
    const theBusiness = rows[0];
    if (!theBusiness) return null;
    if (theBusiness.demo) return "empty" as const;
    const timeZone = businessTimeZone(theBusiness.country);
    const monthEnd = zonedTimeToInstant(`${nextMonthOf(job.month)}-01`, "00:00", timeZone);
    if (monthEnd > now) return null;
    const { rows: existing } = await tx.execute(
      sql`SELECT 1 FROM business_statement WHERE business_id = ${job.businessId} AND month = ${job.month}`,
    );
    if (existing.length > 0) return "exists" as const;
    const sources = await statementSources(tx, job.businessId, monthEnd, timeZone);
    const draft = statementLines(
      job.month,
      sources.purchases,
      sources.redemptions,
      sources.reversals,
    );
    if (draft.lines.length === 0) return "empty" as const;
    const { rows: sequence } = await tx.execute<{ n: string }>(
      sql`SELECT nextval('statement_invoice_seq') AS n`,
    );
    const zero = draft.totalCrc === 0;
    const [statement] = await tx
      .insert(businessStatement)
      .values({
        businessId: job.businessId,
        month: job.month,
        purchasesCount: draft.purchasesCount,
        salesCrc: draft.salesCrc,
        commissionCrc: draft.commissionCrc,
        creditsCrc: draft.creditsCrc,
        totalCrc: draft.totalCrc,
        invoiceReference: simulatedInvoiceReference(job.month, Number(sequence[0]!.n)),
        status: zero ? "paid" : "sent",
        dueOn: statementDueOn(job.month),
        issuedAt: now,
        paidOn: zero ? todayIn(timeZone, now) : null,
        paidMethod: zero ? "none" : null,
      })
      .onConflictDoNothing()
      .returning();
    if (!statement) return "exists" as const;
    await tx.insert(businessStatementLine).values(
      draft.lines.map((line) => ({
        statementId: statement.id,
        kind: line.kind,
        amountCrc: line.amountCrc,
        purchaseId: line.kind === "purchase" || line.kind === "adjustment" ? line.purchaseId : null,
        redemptionId: line.kind === "credit" || line.kind === "reversal" ? line.redemptionId : null,
        note: line.kind === "adjustment" ? line.note : null,
        madeMonth: line.kind === "adjustment" || line.kind === "reversal" ? line.madeMonth : null,
      })),
    );
    const owners = (await businessOwners(tx, [job.businessId])).get(job.businessId) ?? [];
    for (const owner of owners) {
      const rendered = await renderStatementIssued(owner.locale, {
        businessName: theBusiness.name,
        monthLabel: monthLabel(owner.locale, statement.month),
        purchasesCount: statement.purchasesCount,
        sales: money(owner.locale, statement.salesCrc),
        total: money(owner.locale, Math.abs(statement.totalCrc)),
        direction:
          statement.totalCrc > 0 ? "due" : statement.totalCrc < 0 ? "guidesk_pays" : "zero",
        dueOn: day(owner.locale, statement.dueOn),
        instructions: deps.instructions[owner.locale],
        invoiceReference: statement.invoiceReference,
        statementLink: `${deps.portalUrl}/${owner.locale}/provider/statement/history`,
      });
      await deps.queueEmail({ to: owner.email, ...rendered, template: "statement.issued" }, tx);
    }
    return "issued" as const;
  });
  return issued ?? "exists";
}

export function createStatementCloseTickHandler(deps: StatementCloseTickDeps) {
  return async (): Promise<void> => {
    await runInJobSpan(
      { queue: JOB_QUEUES.statementCloseTick },
      async (span) => {
        const queued = await runStatementCloseTick(deps);
        span.set({ "job.outcome": "completed", "job.items": queued });
      },
      deps.span,
    );
  };
}

export function createStatementCloseHandler(deps: StatementCloseDeps) {
  return async (jobs: { id: string; data: unknown }[]): Promise<void> => {
    for (const job of jobs) {
      const data = job.data as Partial<StatementCloseJob> | null;
      if (typeof data?.businessId !== "string" || !/^\d{4}-\d{2}$/.test(data.month ?? "")) {
        console.error(`statement close job ${job.id} has an invalid payload; dropping it`);
        continue;
      }
      await runInJobSpan(
        { queue: JOB_QUEUES.statementClose, attributes: { "job.id": job.id } },
        async (span) => {
          const outcome = await runStatementClose(deps, data as StatementCloseJob);
          span.set({ "job.outcome": outcome });
        },
        deps.span,
      );
    }
  };
}
