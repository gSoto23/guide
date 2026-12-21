import { sql } from "drizzle-orm";
import type { Database } from "./client.js";

/**
 * The reset of a test stage (spec 040 Part C, moved from spec 039 US3; scope confirmed by the
 * founder on 2026-12-21): deletes everything in the public schema in one transaction, users
 * included, and keeps one account, a verified staff account named by the SHA-256 of its email (the
 * email itself would stay in AWS's records of the task's command), with its sign-in methods,
 * passkeys, authenticator app and staff flag. Its workspaces, business accesses and sessions go
 * too. The admin log is kept: it is append-only by design, and the removed accounts' rows keep no
 * staff member, as after any account deletion. The network's settings row, which migration 0046
 * made and the admin settings page edits, stays too. The migrations' record lives in its own schema
 * and is never touched. In the job queue's schema, the jobs waiting or running go, so no queued
 * email or tick acts on deleted rows; its schedules stay (the auditor's review of D4).
 */
export class StageResetError extends Error {
  constructor(
    message: string,
    readonly exitCode: number,
  ) {
    super(message);
  }
}

/** The kept account's own rows; they point only to `user`, so no emptied table is referenced. */
const ACCOUNT_TABLES = {
  user: "id",
  account: "user_id",
  passkey: "user_id",
  two_factor: "user_id",
};
/**
 * The admin log, append-only even for the table's owner, and the one settings row that the
 * product reads by id (both from migration 0046).
 */
const KEPT_TABLES = new Set(["admin_action", "network_setting"]);

export interface ResetCount {
  table: string;
  /** Rows deleted, or that a dry run would delete. */
  rows: number;
}

/**
 * FR-021: the stage the reset runs on names itself, is not production, and is the one typed.
 * Locally (no STAGE, not a deployed build) the stage is `local`.
 */
export function stageToReset(
  typed: string | undefined,
  env: { NODE_ENV?: string; STAGE?: string },
): string {
  if (!typed) throw new StageResetError("--stage is required: the name of the stage to empty.", 1);
  if (typed === "production" || env.STAGE === "production") {
    throw new StageResetError("The reset never runs on production.", 3);
  }
  const actual = env.STAGE ?? (env.NODE_ENV === "production" ? undefined : "local");
  if (!actual) {
    throw new StageResetError(
      "STAGE is not set on a deployed stage, so it can't be told apart from production.",
      3,
    );
  }
  if (typed !== actual) {
    throw new StageResetError(`This is the ${actual} stage, not ${typed}: nothing was deleted.`, 3);
  }
  return actual;
}

/** The confirmation the dry run prints, `<stage>-<rows>-<objects>`, as the real run reads it. */
export interface Confirmation {
  stage: string;
  rows: number;
  objects: number;
}

export function confirmationText(confirmation: Confirmation): string {
  return `${confirmation.stage}-${confirmation.rows}-${confirmation.objects}`;
}

export function parseConfirmation(typed: string | undefined, stage: string): Confirmation {
  const match = /^([a-z0-9-]+)-(\d+)-(\d+)$/.exec(typed ?? "");
  if (!match) {
    throw new StageResetError(
      "--confirm must be <stage>-<rows>-<objects>, as the dry run says.",
      1,
    );
  }
  if (match[1] !== stage) {
    throw new StageResetError(`--confirm names ${match[1]}, not ${stage}: nothing was deleted.`, 3);
  }
  return { stage, rows: Number(match[2]), objects: Number(match[3]) };
}

/** FR-C05: a count may differ from the confirmed one by 10 % or 50, whichever is larger. */
export function closeEnough(confirmed: number, actual: number): boolean {
  return Math.abs(actual - confirmed) <= Math.max(50, Math.ceil(confirmed * 0.1));
}

export interface ResetResult {
  tables: ResetCount[];
  /** Jobs waiting or running in the job queue; 0 where its schema doesn't exist yet. */
  jobs: number;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;

/**
 * Deletes the stage's data but the kept account, and returns each table with the rows it lost
 * (or would lose, on a dry run, which changes nothing), and the queued jobs. It refuses, before
 * any change, unless the kept account exists, is verified and is staff, so nobody is locked out.
 * `approve` sees the counts before anything is deleted and throws to stop the run.
 */
export async function resetStage(
  db: Database,
  options: { keepSha256: string; dryRun: boolean; approve?: (result: ResetResult) => void },
): Promise<ResetResult> {
  const keep = options.keepSha256.trim().toLowerCase();
  if (!SHA256_HEX.test(keep)) {
    throw new StageResetError(
      "--keep-sha256 must be the SHA-256 (64 hex characters) of the kept account's email.",
      1,
    );
  }
  return db.transaction(async (tx) => {
    // The client's 15 s would stop a large stage halfway (rolled back, but not done).
    await tx.execute(sql`SET LOCAL statement_timeout = '5min'`);
    const found = await tx.execute<{ id: string; verified: boolean; staff: boolean | null }>(
      sql`SELECT id, email_verified AS verified, is_staff AS staff FROM "user"
           WHERE encode(sha256(convert_to(lower(email), 'UTF8')), 'hex') = ${keep} FOR UPDATE`,
    );
    const kept = found.rows[0];
    if (!kept || !kept.verified || kept.staff !== true) {
      throw new StageResetError(
        "The account to keep must exist, have a verified email and be staff: nothing was deleted.",
        3,
      );
    }
    // A partitioned table counts once: emptying it empties its partitions.
    const tables = await tx.execute<{ name: string }>(
      sql`SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relispartition
           ORDER BY c.relname`,
    );
    const counts: ResetCount[] = [];
    const emptied: string[] = [];
    for (const { name } of tables.rows) {
      if (KEPT_TABLES.has(name)) continue;
      const column = ACCOUNT_TABLES[name as keyof typeof ACCOUNT_TABLES];
      const counted = await tx.execute<{ n: number }>(
        column
          ? sql`SELECT count(*)::int AS n FROM ${sql.identifier(name)}
                 WHERE ${sql.identifier(column)} <> ${kept.id}`
          : sql`SELECT count(*)::int AS n FROM ${sql.identifier(name)}`,
      );
      counts.push({ table: name, rows: counted.rows[0]!.n });
      if (!column) emptied.push(name);
    }
    // pg-boss makes its schema when the worker first starts; a fresh database has none.
    const queue = await tx.execute<{ present: boolean }>(
      sql`SELECT to_regclass('pgboss.job') IS NOT NULL AS present`,
    );
    const hasQueue = queue.rows[0]!.present;
    const jobs = hasQueue
      ? (
          await tx.execute<{ n: number }>(
            sql`SELECT count(*)::int AS n FROM pgboss.job
                 WHERE state IN ('created', 'retry', 'active')`,
          )
        ).rows[0]!.n
      : 0;
    const result = { tables: counts, jobs };
    options.approve?.(result);
    if (options.dryRun) return result;

    // One statement, so the foreign keys between the emptied tables need no order or CASCADE: a
    // kept table that pointed into an emptied one would stop the whole reset instead.
    if (emptied.length > 0) {
      await tx.execute(
        sql`TRUNCATE ${sql.join(
          emptied.map((name) => sql.identifier(name)),
          sql`, `,
        )} RESTART IDENTITY`,
      );
    }
    // The other accounts go row by row: the admin log's staff column is cleared on the way, the
    // one change its guard allows (migration 0048).
    for (const name of ["account", "passkey", "two_factor"] as const) {
      await tx.execute(sql`DELETE FROM ${sql.identifier(name)} WHERE user_id <> ${kept.id}`);
    }
    await tx.execute(sql`DELETE FROM "user" WHERE id <> ${kept.id}`);
    // Its last workspace is gone: the portal starts it with none.
    await tx.execute(sql`UPDATE "user" SET last_workspace_id = NULL WHERE id = ${kept.id}`);
    // The worker is stopped during a reset (D4), so a running job is abandoned: deleted here, or
    // pg-boss would retry it against deleted rows. Schedules stay.
    if (hasQueue) {
      await tx.execute(sql`DELETE FROM pgboss.job WHERE state IN ('created', 'retry', 'active')`);
    }
    return result;
  });
}
