import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  aiHelpUsage,
  consumeAiHelp,
  createDb,
  membership,
  property,
  user,
  withRlsContext,
  workspace,
  type DbHandle,
} from "../../src/index.js";

/**
 * `consumeAiHelp` (spec 027 FR-037, research R13): counts under the host's RLS context, refuses at
 * the network's cap with the next month's start, starts again each Costa Rica month (spec 035
 * FR-037), and never passes the cap under concurrency. Other test files may change the cap
 * meanwhile, so the checks read the cap each call returns. Fictional data.
 */
let handle: DbHandle;
const host = `host-${randomUUID()}`;
const ws = randomUUID();
let propertyId = "";

/** 31 Dec 23:59:59 in Costa Rica, already 1 Jan in UTC. */
const DECEMBER = new Date("2027-01-01T05:59:59.000Z");
/** 1 Jan 00:00 in Costa Rica (UTC−6). */
const JANUARY = new Date("2027-01-01T06:00:00.000Z");

function consume(now: Date) {
  return withRlsContext(handle.db, { userId: host, workspaceId: ws }, (tx) =>
    consumeAiHelp(tx, ws, propertyId, now),
  );
}

async function setUsed(month: string, used: number): Promise<void> {
  await handle.db
    .update(aiHelpUsage)
    .set({ used })
    .where(and(eq(aiHelpUsage.propertyId, propertyId), eq(aiHelpUsage.month, month)));
}

async function usedIn(month: string): Promise<number | undefined> {
  const [row] = await handle.db
    .select({ used: aiHelpUsage.used })
    .from(aiHelpUsage)
    .where(and(eq(aiHelpUsage.propertyId, propertyId), eq(aiHelpUsage.month, month)));
  return row?.used;
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 10 });
  await handle.db.insert(user).values({ id: host, name: "Host", email: `${host}@example.com` });
  await handle.db.insert(workspace).values({ id: ws, name: "Casa Ayuda", createdBy: host });
  await handle.db.insert(membership).values({ workspaceId: ws, userId: host, role: "owner" });
  const [row] = await handle.db
    .insert(property)
    .values({
      workspaceId: ws,
      name: "Casa Ayuda",
      guideLanguages: ["es"],
      setupStatus: "ready",
      source: "manual",
      createdBy: host,
    })
    .returning({ id: property.id });
  propertyId = row!.id;
});

afterAll(async () => {
  await handle.pool.end();
});

describe("consumeAiHelp (R13)", () => {
  it("counts each action in the property's Costa Rica month, as the host", async () => {
    const first = await consume(DECEMBER);
    expect(first).toMatchObject({ ok: true, used: 1 });
    expect(await consume(DECEMBER)).toMatchObject({ ok: true, used: 2 });
    expect(await usedIn("2026-12-01")).toBe(2);
  });

  it("refuses at the cap with the next month's start, and changes nothing", async () => {
    // Above any cap the network allows (1 to 1 000).
    await setUsed("2026-12-01", 1000);
    const refused = await consume(DECEMBER);
    expect(refused).toEqual({ ok: false, cap: expect.any(Number), renewsAt: JANUARY });
    expect(await usedIn("2026-12-01")).toBe(1000);
  });

  it("starts again on the 1st at 00:00 in Costa Rica", async () => {
    expect(await consume(JANUARY)).toMatchObject({ ok: true, used: 1 });
    expect(await usedIn("2026-12-01")).toBe(1000);
  });

  it("never passes the cap with 20 actions at once", async () => {
    const month = new Date("2027-02-10T12:00:00.000Z");
    const first = await consume(month);
    expect(first.ok).toBe(true);
    // Five actions left under the cap the first call saw.
    await setUsed("2027-02-01", first.cap - 5);
    const results = await Promise.all(Array.from({ length: 20 }, () => consume(month)));
    const counted = results.flatMap((result) => (result.ok ? [result] : []));
    const final = await usedIn("2027-02-01");
    expect(final).toBe(first.cap - 5 + counted.length);
    for (const result of counted) expect(result.used).toBeLessThanOrEqual(result.cap);
    expect(new Set(counted.map((result) => result.used)).size).toBe(counted.length);
    expect(final).toBeLessThanOrEqual(Math.max(...results.map((result) => result.cap)));
    expect(results.filter((result) => !result.ok).length).toBeGreaterThan(0);
  });
});
