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

export async function workspaceIdOf(page: Page): Promise<string> {
  const me = (await (await page.request.get("/api/v1/me")).json()) as { lastWorkspaceId: string };
  return me.lastWorkspaceId;
}

/** A custom limit: a number, the plan's own value ("plan"), or unchanged (undefined). */
type LimitChange = number | "plan" | undefined;

/** Sets a workspace's plan and, optionally, its custom AI reply and seat limits. */
export function setPlan(
  workspaceId: string,
  plan: "free" | "pro" | "business",
  options: { aiReplies?: LimitChange; seats?: LimitChange } = {},
): void {
  const params: unknown[] = [workspaceId, plan];
  const limits = (
    [
      ["ai_reply_monthly_limit", options.aiReplies],
      ["seat_limit", options.seats],
    ] as const
  )
    .filter(([, change]) => change !== undefined)
    .map(([column, change]) => {
      params.push(change === "plan" ? null : change);
      return `, ${column} = $${params.length}::int`;
    })
    .join("");
  runSql(
    `UPDATE workspace SET plan = $2, plan_changed_at = now(), plan_note = 'e2e'${limits},
            updated_at = now()
      WHERE id = $1`,
    params,
  );
}

/**
 * Free has one seat (the owner). Team tests give the signed-in workspace 10 seats as a custom limit,
 * like the pilot default before feature 011, so Free's other limits still apply.
 */
export async function roomForTeam(page: Page): Promise<void> {
  setPlan(await workspaceIdOf(page), "free", { seats: 10 });
}
