import { createHash, randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { sql } from "drizzle-orm";
import {
  createDb,
  membership,
  property,
  tvScreen,
  tvScreenDevice,
  user,
  withRlsContext,
  workspace,
  workspaceDataKey,
  type DbHandle,
  type Transaction,
} from "../../src/index.js";

/**
 * Migration 0069 (spec 040 Part I, design D3): owners and admins read their houses' TV links and
 * screens, never the link's hash or ciphertext or a screen's cookie hash; agents see none; nothing
 * crosses workspaces; the request role only marks a link replaced or a screen removed; a link and
 * a screen must match their house and link. Setup runs in the system context. Fictional data.
 */
let handle: DbHandle;

const ana = `ana-${randomUUID()}`; // owner of A
const alba = `alba-${randomUUID()}`; // admin of A
const aldo = `aldo-${randomUUID()}`; // agent of A
const beto = `beto-${randomUUID()}`; // owner of B
const wsA = randomUUID();
const wsB = randomUUID();

interface Fixture {
  propertyId: string;
  otherPropertyId: string;
  screenId: string;
  deviceId: string;
  dataKeyId: string;
}
const fixtures: Record<string, Fixture> = {};

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

async function expectDbError(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e as { message?: string; cause?: { message?: string } },
  );
  expect(error, "expected the query to fail").toBeDefined();
  expect(`${error?.message ?? ""} ${error?.cause?.message ?? ""}`).toMatch(pattern);
}

async function seed(workspaceId: string, createdBy: string): Promise<Fixture> {
  const db = handle.db;
  const [dataKey] = await db
    .insert(workspaceDataKey)
    .values({ workspaceId, wrappedKey: randomBytes(48), kmsKeyId: "local" })
    .returning({ id: workspaceDataKey.id });
  const props = await db
    .insert(property)
    .values(
      ["Casa Tele", "Casa Otra"].map((name) => ({
        workspaceId,
        name,
        guideLanguages: ["es"] as "es"[],
        setupStatus: "ready" as const,
        source: "manual" as const,
        createdBy,
      })),
    )
    .returning({ id: property.id });
  const propertyId = props[0]!.id;
  const screenId = randomUUID();
  await db.insert(tvScreen).values({
    id: screenId,
    workspaceId,
    propertyId,
    tokenHash: hash(randomUUID()),
    tokenCiphertext: randomBytes(48),
    dataKeyId: dataKey!.id,
    createdBy,
  });
  const [device] = await db
    .insert(tvScreenDevice)
    .values({
      workspaceId,
      propertyId,
      tvScreenId: screenId,
      kind: "page",
      cookieHash: hash(randomUUID()),
    })
    .returning({ id: tvScreenDevice.id });
  return {
    propertyId,
    otherPropertyId: props[1]!.id,
    screenId,
    deviceId: device!.id,
    dataKeyId: dataKey!.id,
  };
}

async function visible(tx: Transaction): Promise<Record<string, string[]>> {
  const ids = async (rows: Promise<{ id: string }[]>) => (await rows).map((row) => row.id);
  return {
    tv_screen: await ids(tx.select({ id: tvScreen.id }).from(tvScreen)),
    tv_screen_device: await ids(tx.select({ id: tvScreenDevice.id }).from(tvScreenDevice)),
  };
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  const db = handle.db;
  await db
    .insert(user)
    .values([ana, alba, aldo, beto].map((id) => ({ id, name: id, email: `${id}@example.com` })));
  await db.insert(workspace).values([
    { id: wsA, name: "Espacio A", createdBy: ana },
    { id: wsB, name: "Espacio B", createdBy: beto },
  ]);
  await db.insert(membership).values([
    { workspaceId: wsA, userId: ana, role: "owner" },
    { workspaceId: wsA, userId: alba, role: "admin" },
    { workspaceId: wsA, userId: aldo, role: "agent" },
    { workspaceId: wsB, userId: beto, role: "owner" },
  ]);
  fixtures.A = await seed(wsA, ana);
  fixtures.B = await seed(wsB, beto);
});

afterAll(async () => {
  await handle.pool.end();
});

describe("TV screen RLS (migration 0069)", () => {
  it("shows owners and admins their own TV link and screens, and nothing of B", async () => {
    for (const userId of [ana, alba]) {
      const rows = await withRlsContext(handle.db, { userId, workspaceId: wsA }, visible);
      expect(rows.tv_screen).toEqual([fixtures.A!.screenId]);
      expect(rows.tv_screen_device).toEqual([fixtures.A!.deviceId]);
    }
    const crossed = await withRlsContext(handle.db, { userId: ana, workspaceId: wsB }, visible);
    expect(Object.values(crossed).flat()).toEqual([]);
  });

  it("shows agents no TV link and no screen", async () => {
    const rows = await withRlsContext(handle.db, { userId: aldo, workspaceId: wsA }, visible);
    expect(Object.values(rows).flat()).toEqual([]);
  });

  it("never lets the request role read the link's hash or ciphertext or a cookie hash", async () => {
    for (const [table, column] of [
      ["tv_screen", "token_hash"],
      ["tv_screen", "token_ciphertext"],
      ["tv_screen", "data_key_id"],
      ["tv_screen_device", "cookie_hash"],
    ] as const) {
      await expectDbError(
        withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
          tx.execute(sql.raw(`SELECT ${column} FROM ${table}`)),
        ),
        /permission denied/,
      );
    }
  });

  it("lets owners open the window and remove a screen, but never insert either", async () => {
    await withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, async (tx) => {
      await tx.execute(
        sql`UPDATE tv_screen SET pairing_open_until = now() + interval '10 minutes' WHERE id = ${fixtures.A!.screenId}`,
      );
      await tx.execute(
        sql`UPDATE tv_screen_device SET removed_at = now(), removed_by = ${ana} WHERE id = ${fixtures.A!.deviceId}`,
      );
    });
    await expectDbError(
      withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
        tx.insert(tvScreen).values({
          id: randomUUID(),
          workspaceId: wsA,
          propertyId: fixtures.A!.otherPropertyId,
          tokenHash: hash(randomUUID()),
          tokenCiphertext: randomBytes(10),
          dataKeyId: fixtures.A!.dataKeyId,
        }),
      ),
      /permission denied/,
    );
    await expectDbError(
      withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
        tx.insert(tvScreenDevice).values({
          workspaceId: wsA,
          propertyId: fixtures.A!.propertyId,
          tvScreenId: fixtures.A!.screenId,
          kind: "page",
          cookieHash: hash(randomUUID()),
        }),
      ),
      /permission denied/,
    );
    await expectDbError(
      withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
        tx.execute(sql`UPDATE tv_screen_device SET last_seen_at = now()`),
      ),
      /permission denied/,
    );
    const agentUpdate = await withRlsContext(handle.db, { userId: aldo, workspaceId: wsA }, (tx) =>
      tx.execute(
        sql`UPDATE tv_screen SET pairing_open_until = now() WHERE id = ${fixtures.A!.screenId} RETURNING id`,
      ),
    );
    expect(agentUpdate.rows).toEqual([]);
    const crossed = await withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
      tx.execute(
        sql`UPDATE tv_screen_device SET removed_at = now() WHERE id = ${fixtures.B!.deviceId} RETURNING id`,
      ),
    );
    expect(crossed.rows).toEqual([]);
  });

  it("refuses a link or screen whose workspace or house differs from its parent", async () => {
    await expectDbError(
      handle.db.insert(tvScreen).values({
        id: randomUUID(),
        workspaceId: wsB,
        propertyId: fixtures.A!.otherPropertyId,
        tokenHash: hash(randomUUID()),
        tokenCiphertext: randomBytes(10),
        dataKeyId: fixtures.B!.dataKeyId,
      }),
      /tv_screen does not match its property/,
    );
    await expectDbError(
      handle.db.insert(tvScreenDevice).values({
        workspaceId: wsA,
        propertyId: fixtures.A!.otherPropertyId,
        tvScreenId: fixtures.A!.screenId,
        kind: "image",
        cookieHash: hash(randomUUID()),
      }),
      /tv_screen_device does not match its screen/,
    );
  });

  it("allows one active TV link per house", async () => {
    await expectDbError(
      handle.db.insert(tvScreen).values({
        id: randomUUID(),
        workspaceId: wsA,
        propertyId: fixtures.A!.propertyId,
        tokenHash: hash(randomUUID()),
        tokenCiphertext: randomBytes(10),
        dataKeyId: fixtures.A!.dataKeyId,
      }),
      /tv_screen_active_uq/,
    );
  });
});
