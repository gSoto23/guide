import type { PgBoss } from "pg-boss";

/**
 * The pg-boss queues and schedules spec 025 retired (research R5): Explore, the copilot, the PMS
 * jobs, property duplicate's media copy, the quiet hours digest and the payment emails. The worker
 * removes them once at start, through pg-boss's own API, so no old cron keeps firing and our
 * migrations stay independent of pg-boss's schema. Delete this file and its call after `UNTIL`:
 * by then every stage has started a worker that ran it.
 */
export const RETIRED_QUEUES = [
  "explore.refresh",
  "explore.references",
  "pms.refresh.schedule",
  "copilot.draft",
  "payment.notify",
  "pms.import",
  "pms.refresh",
  "pms.listings",
  "pms.revoke",
  "media.copy",
  "chat.quiet-digest",
] as const;

export const RETIRED_QUEUES_UNTIL = "2027-03-08";

type RetiringBoss = Pick<PgBoss, "unschedule" | "getQueue" | "deleteQueue">;

/** Unschedules every retired queue and deletes the ones that still exist; returns those. */
export async function removeRetiredQueues(boss: RetiringBoss): Promise<string[]> {
  const removed: string[] = [];
  for (const name of RETIRED_QUEUES) {
    await boss.unschedule(name);
    if (await boss.getQueue(name)) {
      await boss.deleteQueue(name);
      removed.push(name);
    }
  }
  return removed;
}
