import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { QueryResultRow } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createDb,
  createOwnerRole,
  MIGRATIONS_FOLDER,
  runMigrations,
  type DbHandle,
} from "../../src/index.js";

/**
 * Migration 0066 (spec 034a FR-020 to FR-022, research R2): a database stopped at 0065 holds a
 * Free account with 1 house, a Free account with 4 active houses (custom house limit and reply
 * cap), a Pro, a Business and a demo account. After 0066 every house has its account's plan, the
 * Free account over 2 keeps its 2 oldest Free and moves the rest to Pro with a system log entry,
 * accounts that could add houses keep doing so, custom reply caps stay, and the account-level
 * plan columns are gone. It runs its own container because it needs a database stopped at 0065.
 * Fictional data only.
 */
const MIGRATION_TAG = "0066_plans_per_property";

const owner = `owner-${randomUUID()}`;
const ws = {
  small: randomUUID(),
  big: randomUUID(),
  pro: randomUUID(),
  business: randomUUID(),
  demo: randomUUID(),
};
const big = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const bigRemoved = randomUUID();
const proRemoved = randomUUID();

let container: StartedPostgreSqlContainer;
let handle: DbHandle;
let folder: string;

async function rows<T extends QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  return (await handle.pool.query<T>(text, values)).rows;
}

async function exec(text: string, values: unknown[] = []): Promise<void> {
  await handle.pool.query(text, values);
}

async function migrationsUpTo0065(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "guidesk-migrations-0065-"));
  await cp(MIGRATIONS_FOLDER, dir, { recursive: true });
  const journalPath = path.join(dir, "meta", "_journal.json");
  const journal = JSON.parse(await readFile(journalPath, "utf8")) as {
    entries: { idx: number; tag: string }[];
  };
  const cut = journal.entries.findIndex((entry) => entry.tag === MIGRATION_TAG);
  if (cut < 0) throw new Error(`${MIGRATION_TAG} is not in the journal`);
  for (const entry of journal.entries.slice(cut)) {
    const snapshot = `${String(entry.idx).padStart(4, "0")}_snapshot.json`;
    await rm(path.join(dir, `${entry.tag}.sql`));
    await rm(path.join(dir, "meta", snapshot), { force: true });
  }
  journal.entries = journal.entries.slice(0, cut);
  await writeFile(journalPath, JSON.stringify(journal, null, 2));
  return dir;
}

async function account(
  id: string,
  plan: string,
  extra: { demo?: boolean; propertyLimit?: number; seatLimit?: number; aiReplies?: number } = {},
): Promise<void> {
  await exec(
    `INSERT INTO workspace (id, name, created_by, plan, demo, property_limit, seat_limit,
                            ai_reply_monthly_limit)
     VALUES ($1, 'Hospedajes Ensayo', $2, $3, $4, $5, $6, $7)`,
    [
      id,
      owner,
      plan,
      extra.demo ?? false,
      extra.propertyLimit ?? null,
      extra.seatLimit ?? null,
      extra.aiReplies ?? null,
    ],
  );
}

async function house(
  workspaceId: string,
  options: { id?: string; minutesAgo?: number; removed?: boolean } = {},
): Promise<void> {
  const removed = options.removed ?? false;
  await exec(
    `INSERT INTO property (id, workspace_id, name, guide_languages, setup_status, source, created_by,
                           created_at, status, removed_at, purge_after)
     VALUES ($1, $2, 'Casa Ensayo', ARRAY['es'], 'needs_details', 'manual', $3,
             now() - make_interval(mins => $4), $5,
             CASE WHEN $6 THEN now() END, CASE WHEN $6 THEN now() + interval '30 days' END)`,
    [
      options.id ?? randomUUID(),
      workspaceId,
      owner,
      options.minutesAgo ?? 0,
      removed ? "removed" : "active",
      removed,
    ],
  );
}

async function seed(): Promise<void> {
  await exec(`INSERT INTO "user" (id, name, email) VALUES ($1, 'Marta Ensayo', $2)`, [
    owner,
    `${owner}@example.com`,
  ]);
  await account(ws.small, "free");
  await house(ws.small);
  await account(ws.big, "free", { propertyLimit: 5, aiReplies: 700 });
  for (const [index, id] of big.entries()) await house(ws.big, { id, minutesAgo: 40 - index });
  await house(ws.big, { id: bigRemoved, minutesAgo: 50, removed: true });
  await account(ws.pro, "pro", { seatLimit: 5 });
  await house(ws.pro);
  await house(ws.pro, { id: proRemoved, removed: true });
  await account(ws.business, "business");
  await house(ws.business);
  await account(ws.demo, "pro", { demo: true });
  await house(ws.demo);
  await house(ws.demo);
}

async function plansOf(workspaceId: string): Promise<Record<string, string>> {
  const found = await rows<{ id: string; plan: string }>(
    `SELECT id, plan FROM property WHERE workspace_id = $1`,
    [workspaceId],
  );
  return Object.fromEntries(found.map((row) => [row.id, row.plan]));
}

async function settingsOf(workspaceId: string) {
  const [row] = await rows<{
    extra_property_plan: string | null;
    ai_reply_monthly_limit: number | null;
  }>(`SELECT extra_property_plan, ai_reply_monthly_limit FROM workspace WHERE id = $1`, [
    workspaceId,
  ]);
  return row;
}

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:16.16-alpine")
    .withDatabase("guidesk")
    .withUsername("guidesk")
    .withPassword("guidesk_test_only")
    .start();
  const url = await createOwnerRole(container.getConnectionUri());
  folder = await migrationsUpTo0065();
  handle = createDb(url, { max: 1 });
  await migrate(handle.db, { migrationsFolder: folder });
  await seed();
  // The real folder: the migrator applies only what is newer than 0065.
  await runMigrations(url);
}, 300_000);

afterAll(async () => {
  await handle?.pool.end();
  await container?.stop();
  if (folder) await rm(folder, { recursive: true, force: true });
});

describe("migration 0066 (spec 034a plans per property)", () => {
  it("gives every house its account's plan, and the demo houses Pro", async () => {
    expect(Object.values(await plansOf(ws.small))).toEqual(["free"]);
    expect(Object.values(await plansOf(ws.pro))).toEqual(["pro", "pro"]);
    expect((await plansOf(ws.pro))[proRemoved]).toBe("pro");
    expect(Object.values(await plansOf(ws.business))).toEqual(["business"]);
    expect(Object.values(await plansOf(ws.demo))).toEqual(["pro", "pro"]);
  });

  it("keeps the 2 oldest active houses of a Free account Free and moves the rest to Pro", async () => {
    const found = await plansOf(ws.big);
    expect(big.map((id) => found[id])).toEqual(["free", "free", "pro", "pro"]);
    expect(found[bigRemoved]).toBe("free");
    const log = await rows<{
      staff_user_id: string | null;
      action: string;
      before: { plans: Record<string, string> };
      after: { plans: Record<string, string>; note: string };
    }>(`SELECT staff_user_id, action, before, after FROM admin_action WHERE target_id = $1`, [
      ws.big,
    ]);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ staff_user_id: null, action: "account.plan_changed" });
    expect(log[0]!.before.plans).toEqual({ [big[2]!]: "free", [big[3]!]: "free" });
    expect(log[0]!.after.plans).toEqual({ [big[2]!]: "pro", [big[3]!]: "pro" });
    expect(log[0]!.after.note).toMatch(/034/);
    const others = await rows(`SELECT 1 FROM admin_action WHERE target_id = ANY($1::text[])`, [
      [ws.small, ws.pro, ws.business, ws.demo],
    ]);
    expect(others).toHaveLength(0);
  });

  it("lets accounts that could add houses keep adding them, and keeps custom reply caps", async () => {
    expect(await settingsOf(ws.small)).toEqual({
      extra_property_plan: null,
      ai_reply_monthly_limit: null,
    });
    expect(await settingsOf(ws.big)).toEqual({
      extra_property_plan: "pro",
      ai_reply_monthly_limit: 700,
    });
    expect((await settingsOf(ws.pro))?.extra_property_plan).toBe("pro");
    expect((await settingsOf(ws.business))?.extra_property_plan).toBe("business");
    expect((await settingsOf(ws.demo))?.extra_property_plan).toBe("pro");
  });

  it("drops the account plan and the custom house and seat limits", async () => {
    const columns = await rows<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'workspace'
          AND column_name IN ('plan', 'seat_limit', 'property_limit')`,
    );
    expect(columns).toEqual([]);
  });
});
