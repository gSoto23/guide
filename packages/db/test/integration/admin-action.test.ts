import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { adminAction, createDb, user, withRlsContext, type DbHandle } from "../../src/index.js";

/**
 * The admin record is append-only (T005, research R4, SEC-27): staff add their own rows, nobody
 * changes or removes them, and each side of a change stays under 16 KB. Fictional data.
 */
let handle: DbHandle;
const staff = `staff-${randomUUID()}`;
const otherStaff = `staff-${randomUUID()}`;
const host = `host-${randomUUID()}`;

async function expectDbError(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e as { message?: string; cause?: { message?: string } },
  );
  expect(error, "expected the query to fail").toBeDefined();
  expect(`${error?.message ?? ""} ${error?.cause?.message ?? ""}`).toMatch(pattern);
}

const entry = (staffUserId: string) => ({
  staffUserId,
  action: "business.created",
  targetKind: "business",
  targetId: randomUUID(),
  after: { name: "Soda" },
});

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  await handle.db.insert(user).values([
    { id: staff, name: "Staff", email: `${staff}@example.com`, isStaff: true },
    { id: otherStaff, name: "Staff 2", email: `${otherStaff}@example.com`, isStaff: true },
    { id: host, name: "Host", email: `${host}@example.com` },
  ]);
});

afterAll(async () => {
  await handle.pool.end();
});

describe("admin_action (T005)", () => {
  it("lets staff add and read their own rows", async () => {
    const [row] = await withRlsContext(handle.db, { userId: staff }, (tx) =>
      tx.insert(adminAction).values(entry(staff)).returning({ id: adminAction.id }),
    );
    const seen = await withRlsContext(handle.db, { userId: otherStaff }, (tx) =>
      tx.select({ id: adminAction.id }).from(adminAction).where(eq(adminAction.id, row!.id)),
    );
    expect(seen).toEqual([{ id: row!.id }]);
  });

  it("refuses rows for another staff member and rows from hosts", async () => {
    await expectDbError(
      withRlsContext(handle.db, { userId: staff }, (tx) =>
        tx.insert(adminAction).values(entry(otherStaff)),
      ),
      /row-level security/,
    );
    await expectDbError(
      withRlsContext(handle.db, { userId: host }, (tx) =>
        tx.insert(adminAction).values(entry(host)),
      ),
      /row-level security/,
    );
    expect(
      await withRlsContext(handle.db, { userId: host }, (tx) => tx.select().from(adminAction)),
    ).toEqual([]);
  });

  it("refuses updates, deletes and truncation for the app and the owner", async () => {
    const [row] = await handle.db
      .insert(adminAction)
      .values(entry(staff))
      .returning({ id: adminAction.id });
    await expectDbError(
      withRlsContext(handle.db, { userId: staff }, (tx) =>
        tx
          .update(adminAction)
          .set({ action: "business.updated" })
          .where(eq(adminAction.id, row!.id)),
      ),
      /permission denied/,
    );
    await expectDbError(
      withRlsContext(handle.db, { userId: staff }, (tx) =>
        tx.delete(adminAction).where(eq(adminAction.id, row!.id)),
      ),
      /permission denied/,
    );
    await expectDbError(
      handle.db
        .update(adminAction)
        .set({ action: "business.updated" })
        .where(eq(adminAction.id, row!.id)),
      /append-only/,
    );
    await expectDbError(
      handle.db.delete(adminAction).where(eq(adminAction.id, row!.id)),
      /append-only/,
    );
    await expectDbError(handle.db.execute(sql`TRUNCATE admin_action`), /append-only/);
  });

  it("lets only the foreign key clear staff_user_id when the staff account goes (0048)", async () => {
    const leaving = `staff-${randomUUID()}`;
    await handle.db
      .insert(user)
      .values({ id: leaving, name: "Staff", email: `${leaving}@example.com`, isStaff: true });
    const [row] = await handle.db
      .insert(adminAction)
      .values(entry(leaving))
      .returning({ id: adminAction.id });
    // The owner clearing the column by hand is still a change to the record.
    await expectDbError(
      handle.db.update(adminAction).set({ staffUserId: null }).where(eq(adminAction.id, row!.id)),
      /append-only/,
    );
    await handle.db.delete(user).where(eq(user.id, leaving));
    const [kept] = await handle.db
      .select({ staffUserId: adminAction.staffUserId, action: adminAction.action })
      .from(adminAction)
      .where(eq(adminAction.id, row!.id));
    expect(kept).toEqual({ staffUserId: null, action: "business.created" });
  });

  it("checks the action name and the 16 KB limit on each side", async () => {
    await expectDbError(
      handle.db.insert(adminAction).values({ ...entry(staff), action: "Business Created" }),
      /admin_action_action_format/,
    );
    await expectDbError(
      handle.db
        .insert(adminAction)
        .values({ ...entry(staff), after: { text: "a".repeat(17_000) } }),
      /admin_action_after_size/,
    );
  });
});
