import { createHash, randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  agentTrace,
  conversation,
  createDb,
  membership,
  property,
  questionResolution,
  user,
  withRlsContext,
  workspace,
  type DbHandle,
} from "../../src/index.js";

/**
 * RLS on `question_resolution` (spec 032a, migration 0061): members read their workspace's
 * resolutions; any member records a discard, only owners and admins a save; a question is
 * resolved once and never changed; nothing crosses workspaces. Fictional data.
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

const conversations = new Map<string, string>();

async function aTrace(workspaceId: string): Promise<string> {
  let conversationId = conversations.get(workspaceId);
  if (!conversationId) {
    const [prop] = await handle.db
      .insert(property)
      .values({
        workspaceId,
        name: "Casa",
        guideLanguages: ["es"],
        setupStatus: "ready",
        source: "manual",
        createdBy: workspaceId === wsA ? ana : beto,
      })
      .returning({ id: property.id });
    const [conv] = await handle.db
      .insert(conversation)
      .values({
        workspaceId,
        propertyId: prop!.id,
        cookieHash: createHash("sha256").update(randomUUID()).digest("hex"),
        language: "es",
        status: "needs_host",
        needsHostReason: "not_confident",
      })
      .returning({ id: conversation.id });
    conversationId = conv!.id;
    conversations.set(workspaceId, conversationId);
  }
  const [row] = await handle.db
    .insert(agentTrace)
    .values({ workspaceId, conversationId, decision: "held", reason: "not_confident" })
    .returning({ id: agentTrace.id });
  return row!.id;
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
});

afterAll(async () => {
  await handle.pool.end();
});

describe("question_resolution RLS (spec 032a)", () => {
  it("lets an invitado discard but not save, and an owner save", async () => {
    const discarded = await aTrace(wsA);
    const saved = await aTrace(wsA);
    await withRlsContext(handle.db, { userId: aldo, workspaceId: wsA }, (tx) =>
      tx
        .insert(questionResolution)
        .values({ traceId: discarded, workspaceId: wsA, outcome: "discarded", resolvedBy: aldo }),
    );
    await expectDbError(
      withRlsContext(handle.db, { userId: aldo, workspaceId: wsA }, (tx) =>
        tx
          .insert(questionResolution)
          .values({ traceId: saved, workspaceId: wsA, outcome: "saved", resolvedBy: aldo }),
      ),
      /row-level security/,
    );
    await withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
      tx
        .insert(questionResolution)
        .values({ traceId: saved, workspaceId: wsA, outcome: "saved", resolvedBy: ana }),
    );
    const seen = await withRlsContext(handle.db, { userId: aldo, workspaceId: wsA }, (tx) =>
      tx.select({ outcome: questionResolution.outcome }).from(questionResolution),
    );
    expect(seen.map((r) => r.outcome).sort()).toEqual(["discarded", "saved"]);
  });

  it("resolves a question once and never changes or deletes it", async () => {
    const trace = await aTrace(wsA);
    const record = () =>
      withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
        tx
          .insert(questionResolution)
          .values({ traceId: trace, workspaceId: wsA, outcome: "discarded", resolvedBy: ana }),
      );
    await record();
    await expectDbError(record(), /duplicate key|question_resolution_pkey/);
    await expectDbError(
      withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
        tx
          .update(questionResolution)
          .set({ outcome: "saved" })
          .where(eq(questionResolution.traceId, trace)),
      ),
      /permission denied/,
    );
    await expectDbError(
      withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
        tx.delete(questionResolution).where(eq(questionResolution.traceId, trace)),
      ),
      /permission denied/,
    );
  });

  it("keeps workspaces apart", async () => {
    const traceA = await aTrace(wsA);
    const traceB = await aTrace(wsB);
    // A trace of workspace A can't be resolved from workspace B, even naming A's id.
    await expectDbError(
      withRlsContext(handle.db, { userId: beto, workspaceId: wsB }, (tx) =>
        tx
          .insert(questionResolution)
          .values({ traceId: traceA, workspaceId: wsB, outcome: "discarded", resolvedBy: beto }),
      ),
      /row-level security/,
    );
    await expectDbError(
      withRlsContext(handle.db, { userId: beto, workspaceId: wsB }, (tx) =>
        tx
          .insert(questionResolution)
          .values({ traceId: traceA, workspaceId: wsA, outcome: "discarded", resolvedBy: beto }),
      ),
      /row-level security/,
    );
    await withRlsContext(handle.db, { userId: beto, workspaceId: wsB }, (tx) =>
      tx
        .insert(questionResolution)
        .values({ traceId: traceB, workspaceId: wsB, outcome: "discarded", resolvedBy: beto }),
    );
    const fromB = await withRlsContext(handle.db, { userId: beto, workspaceId: wsB }, (tx) =>
      tx.select({ traceId: questionResolution.traceId }).from(questionResolution),
    );
    expect(fromB).toEqual([{ traceId: traceB }]);
  });

  it("keeps a discard bare", async () => {
    const trace = await aTrace(wsA);
    await expectDbError(
      handle.db.execute(
        sql`INSERT INTO question_resolution (trace_id, workspace_id, outcome, published)
            VALUES (${trace}, ${wsA}, 'discarded', true)`,
      ),
      /question_resolution_discard_is_bare/,
    );
  });
});
