import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDb, user, type DbHandle } from "../../src/index.js";
import { setMaster, setStaff, StaffAdminError } from "../../src/staff-admin.js";

/**
 * The founder's staff commands (T013, research R1): grant and remove the role by email, write a
 * security event with no metadata in the same transaction, and exit 4 for an unknown email.
 * Fictional data.
 */
let handle: DbHandle;
const id = `staff-cli-${randomUUID()}`;
const email = `${id}@example.com`;

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  await handle.db.insert(user).values({ id, name: "Ana Staff", email });
});

afterAll(async () => {
  await handle.pool.end();
});

async function isStaff(): Promise<boolean | null> {
  const [row] = await handle.db.select({ isStaff: user.isStaff }).from(user).where(eq(user.id, id));
  return row?.isStaff ?? null;
}

async function events() {
  const result = await handle.db.execute<{
    type: string;
    metadata: unknown;
    actor_user_id: string | null;
  }>(
    sql`SELECT type, metadata, actor_user_id FROM security_event WHERE target_id = ${id} ORDER BY occurred_at`,
  );
  return result.rows;
}

describe("staff commands (T013)", () => {
  it("grants the role by email, case aside, once", async () => {
    expect(await setStaff(handle.db, email.toUpperCase(), true)).toEqual({
      userId: id,
      name: "Ana Staff",
      changed: true,
    });
    expect(await isStaff()).toBe(true);
    expect((await setStaff(handle.db, email, true)).changed).toBe(false);
    expect(await events()).toEqual([{ type: "staff.granted", metadata: {}, actor_user_id: null }]);
  });

  it("removes the role", async () => {
    expect((await setStaff(handle.db, email, false)).changed).toBe(true);
    expect(await isStaff()).toBe(false);
    expect((await events()).map((e) => e.type)).toEqual(["staff.granted", "staff.revoked"]);
  });

  it("refuses unknown and malformed emails", async () => {
    await expect(setStaff(handle.db, "nobody@example.com", true)).rejects.toMatchObject({
      exitCode: 4,
    });
    await expect(setStaff(handle.db, "not-an-email", true)).rejects.toBeInstanceOf(StaffAdminError);
  });
});

describe("the master command (spec 039)", () => {
  const first = { id: `master-a-${randomUUID()}`, name: "Bea Master" };
  const second = { id: `master-b-${randomUUID()}`, name: "Caro Master" };
  const unverified = { id: `master-c-${randomUUID()}`, name: "Dani Sin Verificar" };
  const mail = (account: { id: string }) => `${account.id}@example.com`;
  const flags = async (account: { id: string }) => {
    const [row] = await handle.db
      .select({ staff: user.isStaff, master: user.isMaster })
      .from(user)
      .where(eq(user.id, account.id));
    return row;
  };
  const eventsOf = async (account: { id: string }) =>
    (
      await handle.db.execute<{ type: string; metadata: unknown }>(
        sql`SELECT type, metadata FROM security_event WHERE target_id = ${account.id} ORDER BY occurred_at`,
      )
    ).rows;

  beforeAll(async () => {
    await handle.db.insert(user).values([
      { ...first, email: mail(first), emailVerified: true },
      { ...second, email: mail(second), emailVerified: true },
      { ...unverified, email: mail(unverified) },
    ]);
  });

  it("makes a verified account staff and master, with its events and no actor", async () => {
    await expect(setMaster(handle.db, mail(unverified))).rejects.toMatchObject({ exitCode: 6 });
    expect(await setMaster(handle.db, mail(first))).toEqual({
      userId: first.id,
      name: first.name,
      changed: true,
    });
    expect(await flags(first)).toEqual({ staff: true, master: true });
    expect((await setMaster(handle.db, mail(first))).changed).toBe(false);
    expect(await eventsOf(first)).toEqual([
      { type: "staff.granted", metadata: {} },
      { type: "staff.master_set", metadata: {} },
    ]);
  });

  it("moves the master, keeping the previous one an administrator", async () => {
    await setMaster(handle.db, mail(second));
    expect(await flags(first)).toEqual({ staff: true, master: false });
    expect(await flags(second)).toEqual({ staff: true, master: true });
    expect((await eventsOf(second)).at(-1)).toEqual({
      type: "staff.master_set",
      metadata: { previousUserId: first.id },
    });
  });

  it("never revokes the master, and the database keeps one master who is staff", async () => {
    await expect(setStaff(handle.db, mail(second), false)).rejects.toMatchObject({ exitCode: 5 });
    expect(await flags(second)).toEqual({ staff: true, master: true });
    await expect(
      handle.db.execute(sql`UPDATE "user" SET is_master = true WHERE id = ${first.id}`),
    ).rejects.toMatchObject({ cause: { code: "23505" } });
    await expect(
      handle.db.execute(sql`UPDATE "user" SET is_staff = false WHERE id = ${second.id}`),
    ).rejects.toMatchObject({ cause: { code: "23514" } });
    expect((await setStaff(handle.db, mail(first), false)).changed).toBe(true);
  });
});
