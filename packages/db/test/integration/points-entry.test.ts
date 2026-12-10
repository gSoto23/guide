import { randomUUID } from "node:crypto";
import { addDays } from "@guidesk/domain";
import { and, eq, isNull, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  benefitCode,
  createDb,
  membership,
  pointsEntry,
  property,
  stay,
  user,
  withRlsContext,
  workspace,
  type DbHandle,
} from "../../src/index.js";

/**
 * Spec 028 US4 (T046, data-model.md `points_entry`): the balance is the sum of the code's entries,
 * never below zero, even under concurrent inserts; purchases add and redemptions subtract; entries
 * are append-only; only staff read them through the app role. Fictional data.
 */
let handle: DbHandle;
const owner = `owner-${randomUUID()}`;
const ws = randomUUID();
const otherWs = randomUUID();

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date());

async function expectDbError(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e as { message?: string; cause?: { message?: string } },
  );
  expect(error, "expected the query to fail").toBeDefined();
  expect(`${error?.message ?? ""} ${error?.cause?.message ?? ""}`).toMatch(pattern);
}

/** A stay in La Fortuna's mapped distrito, so the database gives it a code. */
async function aCode(): Promise<string> {
  const [house] = await handle.db
    .insert(property)
    .values({
      workspaceId: ws,
      name: `Casa ${randomUUID().slice(0, 6)}`,
      guideLanguages: ["es"],
      setupStatus: "ready",
      source: "manual",
      createdBy: owner,
      timeZone: "America/Costa_Rica",
      country: "CR",
      latitude: 10.4755,
      longitude: -84.6185,
    })
    .returning({ id: property.id });
  const [row] = await handle.db
    .insert(stay)
    .values({
      workspaceId: ws,
      propertyId: house!.id,
      source: "manual",
      checkInDate: addDays(today(), -1),
      checkoutDate: addDays(today(), 3),
      channel: "Directo",
    })
    .returning({ id: stay.id });
  const [code] = await handle.db
    .select({ id: benefitCode.id })
    .from(benefitCode)
    .where(and(eq(benefitCode.stayId, row!.id), isNull(benefitCode.revokedAt)));
  return code!.id;
}

const entry = (benefitCodeId: string, points: number, workspaceId = ws) => ({
  workspaceId,
  benefitCodeId,
  points,
  source: points > 0 ? ("purchase" as const) : ("redemption" as const),
});

async function balance(benefitCodeId: string): Promise<number> {
  const [row] = await handle.db
    .select({ total: sql<number>`coalesce(sum(${pointsEntry.points}), 0)::int` })
    .from(pointsEntry)
    .where(eq(pointsEntry.benefitCodeId, benefitCodeId));
  return row!.total;
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  await handle.db.insert(user).values({ id: owner, name: owner, email: `${owner}@example.com` });
  await handle.db.insert(workspace).values([
    { id: ws, name: "Points", createdBy: owner },
    { id: otherWs, name: "Other points", createdBy: owner },
  ]);
  await handle.db.insert(membership).values({ workspaceId: ws, userId: owner, role: "owner" });
});

afterAll(async () => {
  await handle.pool.end();
});

describe("points balance (FR-021)", () => {
  it("is the sum of the code's entries", async () => {
    const code = await aCode();
    await handle.db
      .insert(pointsEntry)
      .values([entry(code, 12), entry(code, 30), entry(code, -20)]);
    expect(await balance(code)).toBe(22);
  });

  it("refuses an entry that would take the balance below zero", async () => {
    const code = await aCode();
    await handle.db.insert(pointsEntry).values(entry(code, 10));
    await expectDbError(
      handle.db.insert(pointsEntry).values(entry(code, -11)),
      /points_balance_negative/,
    );
    await handle.db.insert(pointsEntry).values(entry(code, -10));
    expect(await balance(code)).toBe(0);
  });

  it("checks two concurrent redemptions one after the other", async () => {
    const code = await aCode();
    await handle.db.insert(pointsEntry).values(entry(code, 50));
    const results = await Promise.allSettled([
      handle.db.transaction(async (tx) => {
        await tx.insert(pointsEntry).values(entry(code, -40));
        await tx.execute(sql`SELECT pg_sleep(0.2)`);
      }),
      handle.db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_sleep(0.05)`);
        await tx.insert(pointsEntry).values(entry(code, -40));
      }),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await balance(code)).toBe(10);
  });
});

describe("points rules (data-model.md)", () => {
  it("adds with purchases and subtracts with redemptions, never zero", async () => {
    const code = await aCode();
    await handle.db.insert(pointsEntry).values(entry(code, 5));
    for (const bad of [
      { ...entry(code, 5), source: "redemption" as const },
      { ...entry(code, -1), source: "purchase" as const },
      { ...entry(code, 1), points: 0 },
      entry(code, 1_000_001),
      // Spec 029: a correction always names its purchase.
      { ...entry(code, 1), source: "correction" as const },
    ]) {
      await expectDbError(
        handle.db.insert(pointsEntry).values(bad),
        /points_entry_(points_valid|source_link)/,
      );
    }
  });

  it("keeps an entry in its code's workspace", async () => {
    const code = await aCode();
    await expectDbError(
      handle.db.insert(pointsEntry).values(entry(code, 5, otherWs)),
      /workspace must match its code/,
    );
  });

  it("is append-only", async () => {
    const code = await aCode();
    const [row] = await handle.db
      .insert(pointsEntry)
      .values(entry(code, 8))
      .returning({ id: pointsEntry.id });
    await expectDbError(
      handle.db.update(pointsEntry).set({ points: 80 }).where(eq(pointsEntry.id, row!.id)),
      /append-only/,
    );
    await expectDbError(
      handle.db.delete(pointsEntry).where(eq(pointsEntry.id, row!.id)),
      /append-only/,
    );
  });
});

describe("points RLS (AC-SEC-003)", () => {
  it("hides entries from workspace members through the app role", async () => {
    const code = await aCode();
    await handle.db.insert(pointsEntry).values(entry(code, 3));
    const seen = await withRlsContext(handle.db, { userId: owner, workspaceId: ws }, (tx) =>
      tx.select().from(pointsEntry).where(eq(pointsEntry.benefitCodeId, code)),
    );
    expect(seen).toHaveLength(0);
    await expectDbError(
      withRlsContext(handle.db, { userId: owner, workspaceId: ws }, (tx) =>
        tx.insert(pointsEntry).values(entry(code, 3)),
      ),
      /permission denied|row-level security/,
    );
  });
});
