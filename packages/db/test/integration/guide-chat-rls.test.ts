import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inject } from "vitest";
import { sql } from "drizzle-orm";
import {
  agentTrace,
  chatMessage,
  conversation,
  createDb,
  membership,
  property,
  user,
  withRlsContext,
  workspace,
  type DbHandle,
} from "../../src/index.js";

/**
 * RLS on the feature 005 tables (T008, SEC-14, AC-SEC-006), as spec 025 left them: every member
 * reads conversations; only the system connection writes messages and statuses (no member replies,
 * take-overs or drafts); nobody in the request context reads trace model, tokens, or cost; nothing
 * crosses workspaces. Fictional data.
 */
let handle: DbHandle;
const ana = `ana-${randomUUID()}`;
const aldo = `aldo-${randomUUID()}`;
const beto = `beto-${randomUUID()}`;
const wsA = randomUUID();
const wsB = randomUUID();
const ids: Record<string, { conversation: string; trace: string }> = {};

async function expectDbError(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e as { message?: string; cause?: { message?: string } },
  );
  expect(error, "expected the query to fail").toBeDefined();
  expect(`${error?.message ?? ""} ${error?.cause?.message ?? ""}`).toMatch(pattern);
}

async function seed(workspaceId: string, createdBy: string) {
  const db = handle.db;
  const [prop] = await db
    .insert(property)
    .values({
      workspaceId,
      name: "Casa",
      guideLanguages: ["es"],
      setupStatus: "ready",
      source: "manual",
      createdBy,
    })
    .returning({ id: property.id });
  const [conv] = await db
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
  await db.insert(chatMessage).values({
    workspaceId,
    conversationId: conv!.id,
    seq: 1,
    author: "guest",
    body: "¿A qué hora es la salida?",
  });
  const [trace] = await db
    .insert(agentTrace)
    .values({
      workspaceId,
      conversationId: conv!.id,
      decision: "held",
      reason: "not_confident",
      model: "fake",
      inputTokens: 100,
      costUsdMicros: 400,
    })
    .returning({ id: agentTrace.id });
  return { conversation: conv!.id, trace: trace!.id };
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
  ids.A = await seed(wsA, ana);
  ids.B = await seed(wsB, beto);
});

afterAll(async () => {
  await handle.pool.end();
});

describe("feature 005 RLS (T008)", () => {
  it("shows members their workspace's conversations and messages only", async () => {
    const rows = await withRlsContext(
      handle.db,
      { userId: aldo, workspaceId: wsA },
      async (tx) => ({
        conversations: (await tx.select({ id: conversation.id }).from(conversation)).map(
          (r) => r.id,
        ),
        messages: (await tx.select({ id: chatMessage.id }).from(chatMessage)).length,
      }),
    );
    expect(rows.conversations).toEqual([ids.A!.conversation]);
    expect(rows.messages).toBe(1);
    const crossed = await withRlsContext(handle.db, { userId: ana, workspaceId: wsB }, (tx) =>
      tx.select({ id: conversation.id }).from(conversation),
    );
    expect(crossed).toEqual([]);
  });

  it("never lets the request role read trace cost or the cookie hash (FR-031)", async () => {
    for (const statement of [
      "SELECT model FROM agent_trace",
      "SELECT cost_usd_micros FROM agent_trace",
      "SELECT input_tokens FROM agent_trace",
      "SELECT cookie_hash FROM conversation",
    ]) {
      await expectDbError(
        withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
          tx.execute(sql.raw(statement)),
        ),
        /permission denied/,
      );
    }
    const visible = await withRlsContext(handle.db, { userId: ana, workspaceId: wsA }, (tx) =>
      tx.execute(sql`SELECT decision, reason FROM agent_trace`),
    );
    expect(visible.rows).toEqual([{ decision: "held", reason: "not_confident" }]);
  });

  it("lets no member write messages, statuses or traces (spec 025)", async () => {
    for (const userId of [ana, aldo]) {
      for (const author of ["guest", "assistant"] as const) {
        await expectDbError(
          withRlsContext(handle.db, { userId, workspaceId: wsA }, (tx) =>
            tx.insert(chatMessage).values({
              workspaceId: wsA,
              conversationId: ids.A!.conversation,
              seq: 2,
              author,
              body: "Falso",
            }),
          ),
          /permission denied/,
        );
      }
      for (const statement of [
        sql`UPDATE conversation SET status = 'open', needs_host_reason = NULL WHERE id = ${ids.A!.conversation}`,
        sql`UPDATE agent_trace SET decision = 'answered' WHERE id = ${ids.A!.trace}`,
      ]) {
        await expectDbError(
          withRlsContext(handle.db, { userId, workspaceId: wsA }, (tx) => tx.execute(statement)),
          /permission denied/,
        );
      }
    }
  });

  it("keeps no column of the removed inbox (spec 025)", async () => {
    const columns = await handle.db.execute<{ table_name: string; column_name: string }>(sql`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public'
        AND ((table_name = 'conversation'
              AND column_name IN ('done_at', 'done_by', 'taken_over_by', 'taken_over_at'))
          OR (table_name = 'chat_message' AND column_name = 'author_user_id')
          OR (table_name = 'agent_trace'
              AND column_name IN ('copilot_run_id', 'autonomy', 'autonomy_source', 'quiet_hours',
                                  'property_instruction_version_id', 'sent_by', 'edited')))`);
    expect(columns.rows).toEqual([]);
    const tables = await handle.db.execute<{ table_name: string }>(sql`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN ('agent_draft', 'conversation_presence', 'copilot_run',
                           'assistant_suggestion_dismissal', 'chat_held_notice')`);
    expect(tables.rows).toEqual([]);
  });
});
