import type { Database, Transaction } from "@guidesk/db";
import { JOB_QUEUES, costaRicaDate, hasHolidayYear } from "@guidesk/domain";
import { reportAlert } from "@guidesk/observability";
import { renderStatementReminder } from "@guidesk/emails";
import { sql } from "drizzle-orm";
import {
  businessOwners,
  day,
  money,
  monthLabel,
  type BusinessOwnerRecipient,
  type QueueEmail,
} from "./money-emails.js";
import type { AlertFn } from "./money-dead-letter.js";
import { runInJobSpan, type JobSpanDeps } from "./span.js";

/**
 * Collections (spec 031 US2, FR-014, FR-040, research D12). Every hour, in Costa Rica time: a
 * statement still unpaid after its due date (the 10th) becomes overdue and its owners get the
 * first reminder; from the 15th, the second. The reminder columns make each one go out once. From
 * 1 October, operations get a job failure while next year's holiday list is missing.
 */
export const COLLECTIONS_TICK_CRON = "15 * * * *";
/** The second reminder goes out this many days after the due date: the 15th. */
const SECOND_REMINDER_AFTER_DAYS = 5;

export interface CollectionsTickDeps {
  db: Database;
  queueEmail: QueueEmail;
  portalUrl: string;
  /** Guidesk's payment instructions per language (configuration; test text on staging). */
  instructions: { es: string; en: string };
  now?: () => Date;
  span?: JobSpanDeps;
  alert?: AlertFn;
}

/** 08:00 in Costa Rica (UTC−6, no daylight saving): the one tick a day that alerts. */
const DAILY_ALERT_UTC_HOUR = 14;

export interface CollectionsTickReport {
  firstReminders: number;
  secondReminders: number;
  holidaysMissing: boolean;
}

type Reminded = {
  business_id: string;
  business_name: string;
  month: string;
  total_crc: number;
  due_on: string;
  invoice_reference: string;
};

export async function runCollectionsTick(
  deps: CollectionsTickDeps,
): Promise<CollectionsTickReport> {
  const now = deps.now?.() ?? new Date();
  const today = costaRicaDate(now);
  // One transaction: the reminder stamps commit with their email jobs, or neither does and the
  // next tick tries again (review S3 of PR #97).
  const [first, second] = await deps.db.transaction(async (tx) => {
    // A statement whose payment was undone after its reminders went out is overdue again,
    // quietly. Demo statements keep the status the demo gave them, with no reminder (spec 031b
    // FR-010).
    await tx.execute(sql`
      UPDATE business_statement SET status = 'overdue'
      WHERE status = 'sent' AND total_crc > 0 AND due_on < ${today} AND reminder_1_at IS NOT NULL
        AND NOT demo
    `);
    // An undo after the due date leaves a statement overdue without reminders; it gets them too
    // (audit S6).
    const { rows: firstRows } = await tx.execute<Reminded>(sql`
      UPDATE business_statement s SET status = 'overdue', reminder_1_at = ${now}
      FROM business b
      WHERE b.id = s.business_id AND s.status IN ('sent', 'overdue') AND s.total_crc > 0
        AND s.due_on < ${today} AND s.reminder_1_at IS NULL AND NOT s.demo
      RETURNING s.business_id, b.name AS business_name, s.month, s.total_crc,
        s.due_on::text AS due_on, s.invoice_reference
    `);
    // The second one waits at least a day after the first, so one tick never sends both.
    const { rows: secondRows } = await tx.execute<Reminded>(sql`
      UPDATE business_statement s SET reminder_2_at = ${now}
      FROM business b
      WHERE b.id = s.business_id AND s.status = 'overdue' AND s.reminder_2_at IS NULL AND NOT s.demo
        AND s.reminder_1_at <= ${now}::timestamptz - interval '1 day'
        AND s.due_on + ${SECOND_REMINDER_AFTER_DAYS}::int <= ${today}::date
      RETURNING s.business_id, b.name AS business_name, s.month, s.total_crc,
        s.due_on::text AS due_on, s.invoice_reference
    `);
    // The owners of every reminded business in one query (review S5).
    const owners = await businessOwners(
      tx,
      [...firstRows, ...secondRows].map((row) => row.business_id),
    );
    for (const [reminder, rows] of [
      [1, firstRows],
      [2, secondRows],
    ] as const) {
      for (const row of rows) {
        await remind(deps, tx, owners.get(row.business_id) ?? [], row, reminder);
      }
    }
    return [firstRows, secondRows];
  });
  const [year, monthDay] = [Number(today.slice(0, 4)), today.slice(5)];
  return {
    firstReminders: first.length,
    secondReminders: second.length,
    holidaysMissing: monthDay >= "10-01" && !hasHolidayYear(year + 1),
  };
}

async function remind(
  deps: CollectionsTickDeps,
  tx: Transaction,
  owners: readonly BusinessOwnerRecipient[],
  row: Reminded,
  reminder: 1 | 2,
): Promise<void> {
  for (const owner of owners) {
    const rendered = await renderStatementReminder(owner.locale, {
      businessName: row.business_name,
      monthLabel: monthLabel(owner.locale, row.month),
      total: money(owner.locale, Number(row.total_crc)),
      dueOn: day(owner.locale, row.due_on),
      reminder,
      instructions: deps.instructions[owner.locale],
      invoiceReference: row.invoice_reference,
      statementLink: `${deps.portalUrl}/${owner.locale}/provider/statement/history?month=${row.month}`,
    });
    await deps.queueEmail({ to: owner.email, ...rendered, template: "statement.reminder" }, tx);
  }
}

export function createCollectionsTickHandler(deps: CollectionsTickDeps) {
  return async (): Promise<void> => {
    await runInJobSpan(
      { queue: JOB_QUEUES.collectionsTick },
      async (span) => {
        const report = await runCollectionsTick(deps);
        span.set({
          "job.outcome": "completed",
          "job.items": report.firstReminders + report.secondReminders,
        });
        // FR-040: next year's holidays must be added before its first payout dates are computed.
        // Every tick records the failure; one a day alerts operations (review S4).
        if (report.holidaysMissing) {
          span.recordFailure("holidays_missing");
          const now = deps.now?.() ?? new Date();
          if (now.getUTCHours() === DAILY_ALERT_UTC_HOUR) {
            (deps.alert ?? reportAlert)("money_holidays_missing", {
              year: Number(costaRicaDate(now).slice(0, 4)) + 1,
            });
          }
        }
      },
      deps.span,
    );
  };
}
