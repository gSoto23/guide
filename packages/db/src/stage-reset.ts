import { sql } from "drizzle-orm";
import type { Database } from "./client.js";

/**
 * The reset of a test stage (spec 039 US3, research R7; scope confirmed by the founder on
 * 2026-12-21): deletes everything in the public schema in one transaction, users included, and
 * keeps one account, a verified staff account given by email, with its sign-in methods, passkeys,
 * authenticator app and staff flag. Its workspaces, business accesses and sessions go too. The
 * admin log is kept: it is append-only by design, and the removed accounts' rows keep no staff
 * member, as after any account deletion. The network's settings row, which migration 0046 made
 * and the admin settings page edits, stays too. The migrations' record lives in its own schema and
 * is never touched, and neither is the job queue's.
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

/**
 * Deletes the stage's data but the kept account, and returns each table with the rows it lost
 * (or would lose, on a dry run, which changes nothing). It refuses, before any change, unless the
 * kept account exists, is verified and is staff, so nobody is locked out.
 */
export async function resetStage(
  db: Database,
  options: { keepEmail: string; dryRun: boolean },
): Promise<ResetCount[]> {
  const email = options.keepEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email) || email.length > 254) {
    throw new StageResetError("--keep must be the email of the account to keep.", 1);
  }
  return db.transaction(async (tx) => {
    const found = await tx.execute<{ id: string; verified: boolean; staff: boolean | null }>(
      sql`SELECT id, email_verified AS verified, is_staff AS staff FROM "user"
           WHERE lower(email) = ${email} FOR UPDATE`,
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
    if (options.dryRun) return counts;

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
    return counts;
  });
}
