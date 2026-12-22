import { createHash, randomUUID } from "node:crypto";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DbHandle } from "../../src/client.js";
import { runMigrations } from "../../src/migrate.js";
import { createOwnerRole } from "../../src/provision.js";
import {
  closeEnough,
  confirmationText,
  parseConfirmation,
  resetStage,
  StageResetError,
  stageToReset,
} from "../../src/stage-reset.js";

/** The kept account as the command names it: the SHA-256 of its email in lower case. */
const hashOf = (email: string) =>
  createHash("sha256").update(email.trim().toLowerCase()).digest("hex");

/**
 * The reset of a test stage (spec 039 US3, T030): it deletes everything but one verified staff
 * account, the admin log and the network's settings, never the migrations' record; it refuses production, a stage that
 * isn't the one typed, and an account to keep that isn't verified staff (AC-SEC-001, AC-SEC-002);
 * a dry run changes nothing, and a failure deletes nothing. It runs on a database of its own: the
 * other files share theirs. Fictional data.
 */
let container: StartedPostgreSqlContainer;
let handle: DbHandle;

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:16.16-alpine")
    .withDatabase("guidesk")
    .withUsername("guidesk")
    .withPassword("guidesk_test_only")
    .start();
  const url = await createOwnerRole(container.getConnectionUri());
  await runMigrations(url);
  handle = createDb(url, { max: 2 });
}, 180_000);

afterAll(async () => {
  await handle?.pool.end();
  await container?.stop();
});

const count = async (query: ReturnType<typeof sql>) =>
  (await handle.db.execute<{ n: number }>(query)).rows[0]!.n;

/** Every public table with its rows now. */
async function rowsByTable(): Promise<Record<string, number>> {
  const tables = await handle.db.execute<{ name: string }>(
    sql`SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
  );
  const counts: Record<string, number> = {};
  for (const { name } of tables.rows) {
    counts[name] = await count(sql`SELECT count(*)::int AS n FROM ${sql.identifier(name)}`);
  }
  return counts;
}

const migrations = () => count(sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations`);

interface Filled {
  userId: string;
  email: string;
}

/**
 * An account with every sign-in method and a session, its workspace, a security event and, for a
 * staff account, a line in the admin log.
 */
async function fill(options: { staff: boolean; verified?: boolean }): Promise<Filled> {
  const userId = `reset-${randomUUID()}`;
  const email = `${userId}@example.com`;
  const workspaceId = randomUUID();
  const later = new Date(Date.now() + 3_600_000);
  await handle.db.execute(sql`
    INSERT INTO "user" (id, name, email, email_verified, is_staff)
    VALUES (${userId}, 'Ana Prueba', ${email}, ${options.verified ?? true}, ${options.staff})`);
  await handle.db.execute(sql`
    INSERT INTO account (id, account_id, provider_id, user_id)
    VALUES (${randomUUID()}, ${userId}, 'credential', ${userId})`);
  await handle.db.execute(sql`
    INSERT INTO passkey (id, public_key, user_id, credential_id, counter, device_type, backed_up)
    VALUES (${randomUUID()}, 'test-key', ${userId}, ${randomUUID()}, 0, 'singleDevice', false)`);
  await handle.db.execute(sql`
    INSERT INTO two_factor (id, secret, backup_codes, user_id)
    VALUES (${randomUUID()}, 'test-secret', 'test-codes', ${userId})`);
  await handle.db.execute(sql`
    INSERT INTO session (id, expires_at, token, user_id)
    VALUES (${randomUUID()}, ${later}, ${randomUUID()}, ${userId})`);
  await handle.db.execute(sql`
    INSERT INTO verification (id, identifier, value, expires_at)
    VALUES (${randomUUID()}, ${email}, 'test-value', ${later})`);
  await handle.db.execute(sql`
    INSERT INTO workspace (id, name, created_by) VALUES (${workspaceId}, 'Casa de prueba', ${userId})`);
  await handle.db.execute(sql`
    INSERT INTO membership (workspace_id, user_id, role) VALUES (${workspaceId}, ${userId}, 'owner')`);
  await handle.db.execute(sql`
    UPDATE "user" SET last_workspace_id = ${workspaceId} WHERE id = ${userId}`);
  await handle.db.execute(sql`
    INSERT INTO security_event (type, outcome, actor_user_id)
    VALUES ('signin.succeeded', 'success', ${userId})`);
  if (options.staff) {
    await handle.db.execute(sql`
      INSERT INTO admin_action (staff_user_id, action, target_kind, target_id)
      VALUES (${userId}, 'account.plan_changed', 'workspace', ${workspaceId})`);
  }
  return { userId, email };
}

const ACCOUNT_TABLES = ["account", "passkey", "two_factor", "user"];

/** The rows each account table holds for an account. */
async function accountRows(userId: string): Promise<Record<string, number>> {
  const rows: Record<string, number> = {};
  for (const table of ACCOUNT_TABLES) {
    const column = table === "user" ? "id" : "user_id";
    rows[table] = await count(
      sql`SELECT count(*)::int AS n FROM ${sql.identifier(table)} WHERE ${sql.identifier(column)} = ${userId}`,
    );
  }
  return rows;
}

describe("the stage to reset (FR-021)", () => {
  it("is the one it runs on, `local` on a laptop", () => {
    expect(stageToReset("local", { NODE_ENV: "test" })).toBe("local");
    expect(stageToReset("local", {})).toBe("local");
    expect(stageToReset("staging", { NODE_ENV: "production", STAGE: "staging" })).toBe("staging");
  });

  it("refuses no name, production, a deployed stage without STAGE and another stage's name", () => {
    const refusals: [string | undefined, { NODE_ENV?: string; STAGE?: string }, number][] = [
      [undefined, { NODE_ENV: "test" }, 1],
      ["production", { NODE_ENV: "test" }, 3],
      ["staging", { NODE_ENV: "production", STAGE: "production" }, 3],
      ["staging", { NODE_ENV: "production" }, 3],
      ["staging", { NODE_ENV: "test" }, 3],
      ["local", { NODE_ENV: "production", STAGE: "staging" }, 3],
    ];
    for (const [typed, env, exitCode] of refusals) {
      const error = (() => {
        try {
          stageToReset(typed, env);
        } catch (caught) {
          return caught;
        }
        return null;
      })();
      expect(error, `${typed} on ${JSON.stringify(env)}`).toBeInstanceOf(StageResetError);
      expect(error).toMatchObject({ exitCode });
    }
  });
});

describe("the confirmation (FR-C05)", () => {
  it("names the stage and both counts, and refuses another stage's", () => {
    const text = confirmationText({ stage: "staging", rows: 3495, objects: 128 });
    expect(text).toBe("staging-3495-128");
    expect(parseConfirmation(text, "staging")).toEqual({
      stage: "staging",
      rows: 3495,
      objects: 128,
    });
    expect(() => parseConfirmation(text, "local")).toThrow(
      expect.objectContaining({ exitCode: 3 }),
    );
    for (const typed of [undefined, "", "3495-128", "staging-3495", "staging-x-1"]) {
      expect(() => parseConfirmation(typed, "staging"), String(typed)).toThrow(
        expect.objectContaining({ exitCode: 1 }),
      );
    }
  });

  it("allows a change of 10 % or 50, whichever is larger", () => {
    expect(closeEnough(3495, 3495 + 349)).toBe(true);
    expect(closeEnough(3495, 3495 + 351)).toBe(false);
    expect(closeEnough(3495, 3495 - 351)).toBe(false);
    expect(closeEnough(128, 178)).toBe(true);
    expect(closeEnough(128, 179)).toBe(false);
    expect(closeEnough(0, 50)).toBe(true);
  });
});

describe("the reset (FR-020, FR-022)", () => {
  it("refuses an account to keep that is unknown, unverified or not staff, and changes nothing", async () => {
    await fill({ staff: true });
    const host = await fill({ staff: false });
    const unverified = await fill({ staff: true, verified: false });
    const before = await rowsByTable();
    for (const email of ["nadie@example.com", host.email, unverified.email]) {
      for (const dryRun of [true, false]) {
        const error = await resetStage(handle.db, { keepSha256: hashOf(email), dryRun }).catch(
          (caught: unknown) => caught,
        );
        expect(error).toBeInstanceOf(StageResetError);
        expect(error).toMatchObject({ exitCode: 3 });
        // A refusal never repeats the address.
        expect((error as Error).message).not.toContain("@");
      }
    }
    await expect(
      resetStage(handle.db, { keepSha256: "no-es-un-hash", dryRun: true }),
    ).rejects.toMatchObject({ exitCode: 1 });
    expect(await rowsByTable()).toEqual(before);
  });

  it("counts on a dry run what it would delete, and changes nothing", async () => {
    const master = await fill({ staff: true });
    await fill({ staff: true });
    const before = await rowsByTable();

    // The hash of the email as typed, in any case.
    const { tables: counts, jobs } = await resetStage(handle.db, {
      keepSha256: hashOf(master.email.toUpperCase()).toUpperCase(),
      dryRun: true,
    });

    expect(await rowsByTable()).toEqual(before);
    expect(jobs).toBe(0);
    const byTable = Object.fromEntries(counts.map((entry) => [entry.table, entry.rows]));
    expect(byTable.workspace).toBe(before.workspace);
    expect(byTable.user).toBe(before.user! - 1);
    expect(byTable.passkey).toBe(before.passkey! - 1);
    expect(byTable).not.toHaveProperty("admin_action");
    expect(byTable).not.toHaveProperty("network_setting");
    // A partitioned table counts once.
    expect(byTable.security_event).toBe(before.security_event);
    expect(Object.keys(byTable).filter((table) => table.startsWith("security_event_"))).toEqual([]);
    for (const entry of counts) expect(Object.keys(entry).sort()).toEqual(["rows", "table"]);
  });

  it("deletes everything but the kept account, the admin log and the settings", async () => {
    const master = await fill({ staff: true });
    const otherStaff = await fill({ staff: true });
    await fill({ staff: false });
    const logged = await count(sql`SELECT count(*)::int AS n FROM admin_action`);
    const applied = await migrations();
    expect(applied).toBeGreaterThan(0);
    const before = await rowsByTable();

    const { tables: counts } = await resetStage(handle.db, {
      keepSha256: hashOf(master.email),
      dryRun: false,
    });

    const after = await rowsByTable();
    for (const [table, rows] of Object.entries(after)) {
      if (ACCOUNT_TABLES.includes(table)) expect(rows, table).toBe(1);
      else if (table === "admin_action") expect(rows, table).toBe(logged);
      else if (table === "network_setting") expect(rows, table).toBe(1);
      else expect(rows, table).toBe(0);
    }
    expect(await accountRows(master.userId)).toEqual({
      account: 1,
      passkey: 1,
      two_factor: 1,
      user: 1,
    });
    const [kept] = (
      await handle.db.execute<{ is_staff: boolean; last_workspace_id: string | null }>(
        sql`SELECT is_staff, last_workspace_id FROM "user" WHERE id = ${master.userId}`,
      )
    ).rows;
    expect(kept).toEqual({ is_staff: true, last_workspace_id: null });
    // The removed staff account's line stays, with no staff member, like after a purge.
    expect(
      await count(
        sql`SELECT count(*)::int AS n FROM admin_action WHERE staff_user_id = ${otherStaff.userId}`,
      ),
    ).toBe(0);
    expect(
      await count(sql`SELECT count(*)::int AS n FROM admin_action WHERE staff_user_id IS NULL`),
    ).toBeGreaterThan(0);
    expect(await migrations()).toBe(applied);
    // It returns what each table lost.
    for (const entry of counts) {
      expect(entry.rows, entry.table).toBe(before[entry.table]! - (after[entry.table] ?? 0));
    }
  });

  it("deletes nothing when it fails midway", async () => {
    const master = await fill({ staff: true });
    await fill({ staff: false });
    const before = await rowsByTable();
    // A kept table that points into an emptied one stops the whole reset (research R7).
    await handle.db.execute(
      sql`ALTER TABLE passkey ADD COLUMN reset_probe uuid REFERENCES workspace (id)`,
    );
    try {
      await expect(
        resetStage(handle.db, { keepSha256: hashOf(master.email), dryRun: false }),
      ).rejects.toThrow();
      expect(await rowsByTable()).toEqual(before);
    } finally {
      await handle.db.execute(sql`ALTER TABLE passkey DROP COLUMN reset_probe`);
    }
  });

  it("stops before deleting when the counts are not approved", async () => {
    const master = await fill({ staff: true });
    await fill({ staff: false });
    const before = await rowsByTable();
    const refused = new StageResetError("moved", 3);
    await expect(
      resetStage(handle.db, {
        keepSha256: hashOf(master.email),
        dryRun: false,
        approve: () => {
          throw refused;
        },
      }),
    ).rejects.toBe(refused);
    expect(await rowsByTable()).toEqual(before);
  });

  it("deletes the jobs waiting or running and keeps the rest of the queue (D4)", async () => {
    const master = await fill({ staff: true });
    // pg-boss's own schema, reduced to what the reset reads.
    await handle.db.execute(sql`CREATE SCHEMA pgboss`);
    try {
      await handle.db.execute(sql`CREATE TABLE pgboss.job (id uuid PRIMARY KEY, state text)`);
      await handle.db.execute(sql`CREATE TABLE pgboss.schedule (name text PRIMARY KEY)`);
      await handle.db.execute(sql`INSERT INTO pgboss.schedule VALUES ('retention.daily')`);
      for (const state of ["created", "retry", "active", "completed", "failed"]) {
        await handle.db.execute(sql`INSERT INTO pgboss.job VALUES (${randomUUID()}, ${state})`);
      }
      const dry = await resetStage(handle.db, { keepSha256: hashOf(master.email), dryRun: true });
      expect(dry.jobs).toBe(3);
      expect(await count(sql`SELECT count(*)::int AS n FROM pgboss.job`)).toBe(5);

      const done = await resetStage(handle.db, {
        keepSha256: hashOf(master.email),
        dryRun: false,
      });
      expect(done.jobs).toBe(3);
      const left = await handle.db.execute<{ state: string }>(
        sql`SELECT state FROM pgboss.job ORDER BY state`,
      );
      expect(left.rows.map((row) => row.state)).toEqual(["completed", "failed"]);
      expect(await count(sql`SELECT count(*)::int AS n FROM pgboss.schedule`)).toBe(1);
    } finally {
      await handle.db.execute(sql`DROP SCHEMA pgboss CASCADE`);
    }
  });
});
