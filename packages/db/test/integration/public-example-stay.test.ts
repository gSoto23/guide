import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  createDb,
  membership,
  property,
  stay,
  user,
  withRlsContext,
  workspace,
  type DbHandle,
  type Transaction,
} from "../../src/index.js";

/**
 * The public example stay in the database (spec 039, design D5, migration 0073; the auditor's
 * condition 3): only the owner connection, as the seed runs, sets `public_example`. A host request
 * (guidesk_app through withRlsContext) can read it, but neither inserts a stay with it nor changes
 * it on any stay; the partial unique index keeps one per stage, and only on an active stay added by
 * hand. Fictional data.
 */
let handle: DbHandle;
const ana = `ana-${randomUUID()}`;
const examples: string[] = [];

async function house(): Promise<{ workspaceId: string; propertyId: string }> {
  const workspaceId = randomUUID();
  await handle.db
    .insert(workspace)
    .values({ id: workspaceId, name: "Hospedajes Ejemplo", createdBy: ana });
  await handle.db.insert(membership).values({ workspaceId, userId: ana, role: "owner" });
  const [row] = await handle.db
    .insert(property)
    .values({
      workspaceId,
      name: "Casa Ensayo",
      guideLanguages: ["es"],
      setupStatus: "needs_details",
      source: "manual",
      createdBy: ana,
    })
    .returning({ id: property.id });
  return { workspaceId, propertyId: row!.id };
}

const stayOf = (place: { workspaceId: string; propertyId: string }, publicExample = false) => ({
  workspaceId: place.workspaceId,
  propertyId: place.propertyId,
  source: "manual" as const,
  channel: "Directo",
  checkInDate: "2026-11-21",
  checkoutDate: "2027-12-21",
  publicExample,
});

/** Inserts a stay as the owner, as the seed does. */
async function ownerStay(
  place: { workspaceId: string; propertyId: string },
  publicExample = false,
): Promise<string> {
  const [row] = await handle.db
    .insert(stay)
    .values(stayOf(place, publicExample))
    .returning({ id: stay.id });
  if (publicExample) examples.push(row!.id);
  return row!.id;
}

/** Runs `fn` as the house's owner in a host request (guidesk_app). */
function asHost<T>(place: { workspaceId: string }, fn: (tx: Transaction) => Promise<T>) {
  return withRlsContext(handle.db, { userId: ana, workspaceId: place.workspaceId }, fn);
}

async function failure(promise: Promise<unknown>): Promise<string> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e as { message?: string; cause?: { message?: string } },
  );
  expect(error, "expected the write to fail").toBeDefined();
  return `${error?.message ?? ""} ${error?.cause?.message ?? ""}`;
}

const flag = async (stayId: string) =>
  (
    await handle.db
      .select({ publicExample: stay.publicExample })
      .from(stay)
      .where(eq(stay.id, stayId))
  )[0]!.publicExample;

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  await handle.db.insert(user).values({ id: ana, name: ana, email: `${ana}@example.com` });
});

afterAll(async () => {
  // The index allows one per database: leave none for the other files.
  for (const id of examples) await handle.db.delete(stay).where(eq(stay.id, id));
  await handle.pool.end();
});

describe("the public example stay in the database (spec 039, migration 0073)", () => {
  it("is set by the owner connection only, once per stage", async () => {
    const first = await house();
    const example = await ownerStay(first, true);
    expect(await flag(example)).toBe(true);
    // The partial unique index: a second example, in any account, is refused.
    expect(await failure(ownerStay(await house(), true))).toMatch(/stay_one_public_example/);
    // A host reads it like any column of a stay of theirs.
    const [seen] = await asHost(first, (tx) =>
      tx.select({ publicExample: stay.publicExample }).from(stay).where(eq(stay.id, example)),
    );
    expect(seen).toEqual({ publicExample: true });
  });

  it("refuses a host request an insert with it, and any change of it (condition 3)", async () => {
    const place = await house();
    expect(
      await failure(asHost(place, (tx) => tx.insert(stay).values(stayOf(place, true)))),
    ).toMatch(/public_example_not_writable/);
    // A stay without it is added as before.
    const [added] = await asHost(place, (tx) =>
      tx.insert(stay).values(stayOf(place)).returning({ id: stay.id }),
    );
    expect(await flag(added!.id)).toBe(false);

    const normal = await ownerStay(place);
    expect(
      await failure(
        asHost(place, (tx) =>
          tx.update(stay).set({ publicExample: true }).where(eq(stay.id, normal)),
        ),
      ),
    ).toMatch(/public_example_not_writable/);
    expect(await flag(normal)).toBe(false);

    const example = examples[0]!;
    const owner = (
      await handle.db
        .select({ workspaceId: stay.workspaceId })
        .from(stay)
        .where(eq(stay.id, example))
    )[0]!;
    expect(
      await failure(
        asHost(owner, (tx) =>
          tx.update(stay).set({ publicExample: false }).where(eq(stay.id, example)),
        ),
      ),
    ).toMatch(/public_example_not_writable/);
    expect(await flag(example)).toBe(true);
  });

  it("is only an active stay added by hand", async () => {
    const place = await house();
    // Cancelling it, even as the owner, breaks the check: the example stays open.
    expect(
      await failure(
        handle.db
          .update(stay)
          .set({ status: "cancelled", cancelledAt: new Date() })
          .where(eq(stay.id, examples[0]!)),
      ),
    ).toMatch(/stay_public_example_manual/);
    expect(
      await failure(
        handle.db.insert(stay).values({
          ...stayOf(place, true),
          status: "hidden",
        }),
      ),
    ).toMatch(/stay_public_example_manual/);
  });
});
