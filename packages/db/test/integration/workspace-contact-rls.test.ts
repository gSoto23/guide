import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  createDb,
  membership,
  user,
  withRlsContext,
  workspace,
  workspaceContact,
  type DbHandle,
} from "../../src/index.js";

/**
 * RLS on `workspace_contact` (spec 026, migration 0044): members read their workspace's request
 * channels; owners and admins write them; agents cannot; nothing crosses workspaces; the CHECKs
 * keep an enabled channel tied to a value. Fictional data.
 */
let handle: DbHandle;
const ana = `ana-${randomUUID()}`;
const aldo = `aldo-${randomUUID()}`;
const beto = `beto-${randomUUID()}`;
const wsA = randomUUID();
const wsB = randomUUID();

async function expectDbError(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e as { message?: string; cause?: { message?: string } },
  );
  expect(error, "expected the query to fail").toBeDefined();
  expect(`${error?.message ?? ""} ${error?.cause?.message ?? ""}`).toMatch(pattern);
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  await handle.db
    .insert(user)
    .values([ana, aldo, beto].map((id) => ({ id, name: id, email: `${id}@example.com` })));
  await handle.db.insert(workspace).values([
    { id: wsA, name: "A", createdBy: ana },
    { id: wsB, name: "B", createdBy: beto },
  ]);
  await handle.db.insert(membership).values([
    { workspaceId: wsA, userId: ana, role: "owner" },
    { workspaceId: wsA, userId: aldo, role: "agent" },
    { workspaceId: wsB, userId: beto, role: "owner" },
  ]);
  await handle.db
    .insert(workspaceContact)
    .values({ workspaceId: wsB, whatsappNumber: "50688880000", whatsappEnabled: true });
});

afterAll(async () => {
  await handle.pool.end();
});

describe("workspace_contact RLS (spec 026)", () => {
  it("lets an owner write and an agent only read", async () => {
    await withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, async (tx) => {
      await tx.insert(workspaceContact).values({
        workspaceId: wsA,
        whatsappNumber: "50687776666",
        whatsappEnabled: true,
        email: "casa@example.com",
        updatedBy: ana,
      });
      await tx
        .update(workspaceContact)
        .set({ emailEnabled: true, urgentPhone: "50687776666", version: 2 })
        .where(eq(workspaceContact.workspaceId, wsA));
    });
    const seen = await withRlsContext(handle.db, { userId: aldo, workspaceId: wsA }, (tx) =>
      tx
        .select({
          workspaceId: workspaceContact.workspaceId,
          emailEnabled: workspaceContact.emailEnabled,
          version: workspaceContact.version,
        })
        .from(workspaceContact),
    );
    expect(seen).toEqual([{ workspaceId: wsA, emailEnabled: true, version: 2 }]);

    const updated = await withRlsContext(handle.db, { userId: aldo, workspaceId: wsA }, (tx) =>
      tx
        .update(workspaceContact)
        .set({ whatsappEnabled: false })
        .where(eq(workspaceContact.workspaceId, wsA))
        .returning({ id: workspaceContact.id }),
    );
    expect(updated).toEqual([]);
  });

  it("keeps agents from inserting and workspaces apart", async () => {
    await handle.db.delete(workspaceContact).where(eq(workspaceContact.workspaceId, wsA));
    await expectDbError(
      withRlsContext(handle.db, { userId: aldo, workspaceId: wsA }, (tx) =>
        tx.insert(workspaceContact).values({ workspaceId: wsA }),
      ),
      /row-level security/,
    );
    await expectDbError(
      withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
        tx.insert(workspaceContact).values({ workspaceId: wsB }),
      ),
      /row-level security|duplicate key/,
    );
    const others = await withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
      tx.select().from(workspaceContact).where(eq(workspaceContact.workspaceId, wsB)),
    );
    expect(others).toEqual([]);
  });

  it("ties an enabled channel to its value", async () => {
    const insert = (values: Partial<typeof workspaceContact.$inferInsert>) =>
      handle.db.insert(workspaceContact).values({ workspaceId: wsA, ...values });
    await expectDbError(insert({ whatsappEnabled: true }), /workspace_contact_whatsapp_enabled/);
    await expectDbError(insert({ emailEnabled: true }), /workspace_contact_email_enabled/);
    await expectDbError(
      insert({ whatsappNumber: "+506 8888" }),
      /workspace_contact_whatsapp_valid/,
    );
    await expectDbError(insert({ email: "@example.com" }), /workspace_contact_email_valid/);
    await expectDbError(insert({ urgentPhone: "123" }), /workspace_contact_urgent_phone_valid/);
  });
});
