import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";

/**
 * SQL on the e2e database (spec 027 research R7), the way `scripts/e2e-ci.sh` clears the rate
 * limits: node with the db package's `pg`, `DATABASE_URL` from the environment or the repo's
 * `.env`. End-to-end tests run against the local stack only: a database on any other host is
 * refused before connecting (review S-E2). Plans and limits are set here since the founder's plan
 * command was replaced by the admin portal.
 */
function dbPackage(): string {
  for (const candidate of [resolve(process.cwd(), ".."), process.cwd()]) {
    const path = resolve(candidate, "packages/db");
    if (existsSync(resolve(path, "package.json"))) return path;
  }
  throw new Error("Run the e2e tests from the repository or its e2e folder");
}

const SCRIPT = `
const { Client } = require("pg");
const [statement, params] = process.argv.slice(1);
const url = process.env.DATABASE_URL ?? "";
const host = (() => { try { return new URL(url).hostname; } catch { return ""; } })();
if (!["localhost", "127.0.0.1", "[::1]", "::1"].includes(host)) {
  console.error("The e2e SQL helper runs on a local database only, not on " + (host || "no host"));
  process.exit(1);
}
const client = new Client({ connectionString: url });
client
  .connect()
  .then(() => client.query(statement, JSON.parse(params)))
  .then((result) => { process.stdout.write(JSON.stringify(result.rows ?? [])); return client.end(); })
  .catch((error) => { console.error(error.message); process.exit(1); });
`;

/** Runs one statement with its parameters; throws with the database's message on failure. */
export function runSql(statement: string, params: unknown[] = []): void {
  querySql(statement, params);
}

/** Runs one statement and returns its rows. */
export function querySql<T>(statement: string, params: unknown[] = []): T[] {
  const result = spawnSync(
    process.execPath,
    ["--env-file-if-exists=../../.env", "-e", SCRIPT, statement, JSON.stringify(params)],
    { cwd: dbPackage(), encoding: "utf8" },
  );
  if (result.status !== 0) throw new Error(`SQL failed: ${result.stderr}`);
  return JSON.parse(result.stdout || "[]") as T[];
}

/**
 * Leaves a fictional account with no workspace (spec 041) the way it happens for real: the
 * workspaces it owns are purged, as `purge_due_workspaces()` does after the deletion window, and it
 * leaves the others. A workspace always keeps its one owner, so the owner's membership can't go
 * alone.
 */
export function removeWorkspaces(email: string): void {
  const user = `(SELECT id FROM "user" WHERE lower(email) = lower($1))`;
  runSql(
    `DELETE FROM workspace WHERE id IN
       (SELECT workspace_id FROM membership WHERE user_id = ${user} AND role = 'owner')`,
    [email],
  );
  runSql(`DELETE FROM membership WHERE user_id = ${user}`, [email]);
  runSql(`UPDATE "user" SET last_workspace_id = NULL WHERE id = ${user}`, [email]);
}

/** Starts the guide's requests-a-minute count again, for a test that opens many guest pages. */
export function clearGuestLimit(): void {
  runSql("DELETE FROM rate_limit_bucket WHERE key LIKE 'guest:ip:%'");
}

export async function workspaceIdOf(page: Page): Promise<string> {
  const me = (await (await page.request.get("/api/v1/me")).json()) as { lastWorkspaceId: string };
  return me.lastWorkspaceId;
}

/**
 * Spec 034a, as staff would in A7: every active house of a workspace on `houses`, the plan of houses
 * added after the 2 Free ones (`extra`, null for none), and the custom AI reply cap (`aiReplies`, a
 * number or "plan" for the plans' sum). Left out, a value stays as it is.
 */
export function setPlans(
  workspaceId: string,
  options: {
    houses?: "free" | "pro" | "business";
    extra?: "pro" | "business" | null;
    aiReplies?: number | "plan";
  },
): void {
  if (options.houses) {
    runSql(
      `UPDATE property SET plan = $2, updated_at = now()
        WHERE workspace_id = $1 AND status = 'active'`,
      [workspaceId, options.houses],
    );
  }
  const params: unknown[] = [workspaceId];
  const sets: string[] = [];
  if (options.extra !== undefined) {
    params.push(options.extra);
    sets.push(`extra_property_plan = $${params.length}::text`);
  }
  if (options.aiReplies !== undefined) {
    params.push(options.aiReplies === "plan" ? null : options.aiReplies);
    sets.push(`ai_reply_monthly_limit = $${params.length}::int`);
  }
  sets.push("plan_changed_at = now()", "plan_note = 'e2e'", "updated_at = now()");
  runSql(`UPDATE workspace SET ${sets.join(", ")} WHERE id = $1`, params);
}
