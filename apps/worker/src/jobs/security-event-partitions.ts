import { sql } from "drizzle-orm";
import type { Database } from "@guidesk/db";
import { JOB_QUEUES } from "@guidesk/domain";
import { runInJobSpan, type JobSpanDeps } from "./span.js";

/**
 * Keeps `security_event` partitioned ahead (audit finding SCL-B-20). On the first day of each month
 * it creates the partitions of this month and the next three, so the table is always two to three
 * months ahead. `security_event_create_partition` (migration 0042) skips a month that already has
 * its partition, so a run can repeat safely, and the queue's `singleton` policy keeps two runs from
 * racing. It also counts the rows in the default partition. A row there means a month had no
 * partition when its events arrived, and that month's partition can no longer be created, so the
 * run records a failure. Each month is created on its own, so a month that fails leaves the later
 * months still partitioned. It logs counts only.
 */
export const SECURITY_EVENT_PARTITIONS_CRON = "30 3 1 * *";

/** Months after the current one that get a partition. */
export const PARTITION_MONTHS_AHEAD = 3;

export interface SecurityEventPartitionsDeps {
  db: Database;
  now?: () => Date;
  span?: JobSpanDeps;
}

export interface SecurityEventPartitionsResult {
  /** The partitions this run created, such as `security_event_y2027m04`. */
  created: string[];
  /**
   * The partitions this run could not create, most often because the default partition already
   * holds rows of that month. Anything here needs a person.
   */
  failed: string[];
  /** Rows in `security_event_default`; anything above 0 needs a person. */
  defaultRows: number;
}

/** The first day of the month `offset` months after `now`'s month, in UTC, as `YYYY-MM-DD`. */
function monthStart(now: Date, offset: number): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1))
    .toISOString()
    .slice(0, 10);
}

/** Creates the missing partitions of this month and the next three. */
export async function runSecurityEventPartitions(
  deps: SecurityEventPartitionsDeps,
): Promise<SecurityEventPartitionsResult> {
  const now = deps.now?.() ?? new Date();
  const created: string[] = [];
  const failed: string[] = [];
  for (let offset = 0; offset <= PARTITION_MONTHS_AHEAD; offset += 1) {
    const start = monthStart(now, offset);
    const name = `security_event_y${start.slice(0, 4)}m${start.slice(5, 7)}`;
    const existing = await deps.db.execute<{ present: boolean }>(
      sql`SELECT to_regclass(${`public.${name}`}) IS NOT NULL AS present`,
    );
    if (existing.rows[0]?.present) continue;
    try {
      // Its own transaction (a savepoint inside one), so a failure leaves the later months.
      await deps.db.transaction((tx) =>
        tx.execute(sql`SELECT security_event_create_partition(${start}::date)`),
      );
      created.push(name);
    } catch {
      // The error is dropped unread: the month is what the run reports.
      failed.push(name);
    }
  }
  const fallback = await deps.db.execute<{ rows: number }>(
    sql`SELECT count(*)::int AS rows FROM public.security_event_default`,
  );
  return { created, failed, defaultRows: fallback.rows[0]?.rows ?? 0 };
}

/** The pg-boss handler for the monthly schedule: one span per run (constitution VIII). */
export function createSecurityEventPartitionsHandler(deps: SecurityEventPartitionsDeps) {
  return async (): Promise<void> => {
    await runInJobSpan(
      { queue: JOB_QUEUES.securityEventPartitions },
      async (span) => {
        const result = await runSecurityEventPartitions(deps);
        span.set({
          "job.outcome": "completed",
          "job.created": result.created.length,
          "job.failed": result.failed.length,
        });
        if (result.failed.length > 0) {
          span.recordFailure("partition_not_created");
          console.error(
            `security_event: ${result.failed.length} monthly partitions could not be created`,
          );
        }
        if (result.defaultRows > 0) {
          span.recordFailure("default_partition_rows");
          console.error(
            `security_event_default holds ${result.defaultRows} rows: a month had no partition`,
          );
        }
      },
      deps.span,
    );
  };
}
