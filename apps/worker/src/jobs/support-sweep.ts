import { sql } from "drizzle-orm";
import { closeSupportAccess, type Database } from "@guidesk/db";
import { COSTA_RICA_TIME_ZONE, JOB_QUEUES } from "@guidesk/domain";
import { renderSupportChanges, type EmailLocale } from "@guidesk/emails";
import { membersOf } from "./chat-reply.js";
import type { QueueEmail } from "./money-emails.js";
import { runInJobSpan, type JobSpanDeps } from "./span.js";

/**
 * Support accesses (spec 046 FR-C01, FR-C23), every minute: an open access past its 60 minutes
 * ends as `expired` (with its admin record and the owner's security event), and each ended access
 * with changes emails the workspace's owners once. The access is stamped in the transaction that
 * queues the emails, so a retry never sends twice. Counts only in the span.
 */
export const SUPPORT_SWEEP_CRON = "* * * * *";

/** At most this many accesses per run and step; the next run takes the rest. */
const BATCH = 100;

export interface SupportSweepDeps {
  db: Database;
  queueEmail: QueueEmail;
  portalUrl: string;
  span?: JobSpanDeps;
}

export interface SupportSweepReport {
  expired: number;
  notified: number;
}

function formatter(locale: EmailLocale, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
    ...options,
    timeZone: COSTA_RICA_TIME_ZONE,
  });
}

export async function runSupportSweep(deps: SupportSweepDeps): Promise<SupportSweepReport> {
  const { db } = deps;
  const report: SupportSweepReport = { expired: 0, notified: 0 };
  const due = await db.execute<{ id: string }>(sql`
    SELECT id FROM support_access
     WHERE ended_at IS NULL AND expires_at <= now()
     ORDER BY expires_at
     LIMIT ${BATCH}`);
  for (const row of due.rows) {
    if (await closeSupportAccess(db, row.id, "expired")) report.expired += 1;
  }

  const ended = await db.execute<{ id: string }>(sql`
    SELECT id FROM support_access
     WHERE ended_at IS NOT NULL AND changed AND owner_notified_at IS NULL
     ORDER BY ended_at
     LIMIT ${BATCH}`);
  for (const candidate of ended.rows) {
    const sent = await db.transaction(async (tx) => {
      const claimed = await tx.execute<{
        workspace_id: string;
        reason: string;
        opened_at: Date | string;
        ended_at: Date | string;
        changed_property_ids: string[];
        changed_outside: string[];
      }>(sql`
        UPDATE support_access SET owner_notified_at = now()
         WHERE id = ${candidate.id} AND owner_notified_at IS NULL
         RETURNING workspace_id, reason, opened_at, ended_at, changed_property_ids,
                   changed_outside`);
      const access = claimed.rows[0];
      if (!access) return false;
      const ids = access.changed_property_ids ?? [];
      const houses =
        ids.length > 0
          ? (
              await tx.execute<{ name: string }>(sql`
                SELECT name FROM property
                 WHERE workspace_id = ${access.workspace_id}
                   AND id = ANY(${`{${ids.join(",")}}`}::uuid[])
                 ORDER BY name`)
            ).rows.map((house) => house.name)
          : [];
      // Writes with no house are shared blocks and their content; an extra always has a house.
      const shared = (access.changed_outside ?? []).length > 0;
      const openedAt = new Date(access.opened_at);
      const endedAt = new Date(access.ended_at);
      for (const owner of await membersOf(tx, access.workspace_id, ["owner"])) {
        const time = formatter(owner.locale, { timeStyle: "short" });
        const rendered = await renderSupportChanges(owner.locale, {
          date: formatter(owner.locale, { dateStyle: "long" }).format(openedAt),
          start: time.format(openedAt),
          end: time.format(endedAt),
          reason: access.reason,
          houses,
          shared,
          securityLogUrl: `${deps.portalUrl}/${owner.locale}/settings/security-log`,
        });
        await deps.queueEmail({ to: owner.email, ...rendered, template: "support.changes" }, tx);
      }
      return true;
    });
    if (sent) report.notified += 1;
  }
  return report;
}

/** The pg-boss handler: one span per run with counts only (constitution VIII). */
export function createSupportSweepHandler(deps: SupportSweepDeps) {
  return async (): Promise<void> => {
    await runInJobSpan(
      { queue: JOB_QUEUES.supportSweep },
      async (span) => {
        const report = await runSupportSweep(deps);
        span.set({
          "job.outcome": "completed",
          "accesses.expired": report.expired,
          "accesses.notified": report.notified,
        });
      },
      deps.span,
    );
  };
}
