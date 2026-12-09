import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDb, user, type DbHandle } from "../../src/index.js";
import { setStaff, StaffAdminError } from "../../src/staff-admin.js";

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
