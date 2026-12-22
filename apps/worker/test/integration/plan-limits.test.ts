import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  agentTrace,
  aiTopUp,
  assistantTest,
  chatUsageDaily,
  conversation,
  createDb,
  property,
  stay,
  workspace,
  type DbHandle,
} from "@guidesk/db";
import { EXAMPLE_STAY, EXAMPLE_STAY_CHAT_LIMIT_TEXT } from "@guidesk/domain";
import { recordUsage, usageToday } from "../../src/jobs/assistant-pipeline.js";
import { runAssistantTest } from "../../src/jobs/assistant-test.js";
import {
  assistantMessages,
  deps,
  guestSays,
  methods,
  run,
  seed,
  stateOf,
  useChatDb,
  type Seeded,
} from "./chat-helpers.js";

/**
 * Monthly AI replies (feature 011 US1, T006; feature 019; spec 034a FR-004): at the cap the guide
 * chat holds with `monthly_limit` and no model call is made, unless a top-up has replies left;
 * assistant tests still answer. Usage of earlier months does not count; the cap is 50 when any
 * active house is Free, plus 100 per Pro and 200 per Business house; a custom cap replaces it.
 * Fictional data only.
 */
let handle: DbHandle;

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  useChatDb(handle);
});

afterAll(async () => {
  await handle.pool.end();
});

/** Replies recorded on the first day of this Costa Rica month (or `day` when given). */
async function used(
  s: Seeded,
  replies: number,
  day = sql`date_trunc('month', now() AT TIME ZONE 'America/Costa_Rica')::date`,
) {
  await handle.db.insert(chatUsageDaily).values({
    workspaceId: s.workspaceId,
    propertyId: s.propertyId,
    day,
    replies,
  });
}

async function onPlan(s: Seeded, values: Partial<typeof workspace.$inferInsert>) {
  await handle.db.update(workspace).set(values).where(eq(workspace.id, s.workspaceId));
}

describe("guide chat at the monthly limit (FR-007)", () => {
  it("holds a Free account at 50 replies without a model call and names the monthly limit", async () => {
    const s = await seed();
    await used(s, 50);
    const id = await guestSays(s, "¿A qué hora es la salida?");
    const { deps: d, llm, emails } = deps();
    expect(await run(s, d, id)).toBe("held");
    expect(methods(llm)).toEqual([]);
    expect((await stateOf(s)).conv).toEqual({ status: "needs_host", reason: "monthly_limit" });
    const [trace] = await handle.db
      .select({ reason: agentTrace.reason })
      .from(agentTrace)
      .where(eq(agentTrace.conversationId, s.conversationId));
    expect(trace?.reason).toBe("monthly_limit");
    // The daily notice is for the daily budgets only; the monthly emails come from plan-usage.tick.
    expect(emails.filter((email) => email.template === "chat.limit_reached")).toEqual([]);
    // The team's "needs you" email names the monthly limit.
    const needsHost = emails.filter((email) => email.template === "chat.needs_host");
    expect(needsHost.length).toBeGreaterThan(0);
    expect(needsHost.map((email) => email.text).join("\n")).toMatch(
      /Se acabaron las respuestas de IA de este mes|This month's AI replies are used up/,
    );
    expect(needsHost.map((email) => email.text).join("\n")).not.toContain("undefined");
  });

  it("answers at 49 replies and ignores earlier months", async () => {
    const s = await seed();
    await used(s, 49);
    await used(
      s,
      500,
      sql`(date_trunc('month', now() AT TIME ZONE 'America/Costa_Rica') - interval '1 day')::date`,
    );
    const id = await guestSays(s, "¿A qué hora es la salida?");
    const { deps: d, llm } = deps();
    expect(await run(s, d, id)).toBe("answered");
    expect(methods(llm).length).toBeGreaterThan(0);
  });

  it("adds 100 replies per Pro and 200 per Business house, and applies a custom cap", async () => {
    const pro = await seed();
    await handle.db.update(property).set({ plan: "pro" }).where(eq(property.id, pro.propertyId));
    await handle.db.insert(property).values({
      workspaceId: pro.workspaceId,
      name: "Casa Segunda",
      guideLanguages: ["es"],
      setupStatus: "ready",
      source: "manual",
      plan: "business",
    });
    await used(pro, 299);
    const first = await guestSays(pro, "¿A qué hora es la salida?");
    expect(await run(pro, deps().deps, first)).toBe("answered");
    // The answer above was reply 300 of 100 + 200.
    const second = await guestSays(pro, "¿Hay parqueo?");
    const { deps: d, llm } = deps();
    expect(await run(pro, d, second)).toBe("held");
    expect(methods(llm)).toEqual([]);

    const custom = await seed();
    await onPlan(custom, { aiReplyMonthlyLimit: 5 });
    await used(custom, 5);
    const asked = await guestSays(custom, "¿A qué hora es la salida?");
    expect(await run(custom, deps().deps, asked)).toBe("held");
    expect((await stateOf(custom)).conv.reason).toBe("monthly_limit");
  });

  it("drops to 50 while a month stays unpaid after its last try, over any custom cap (034b)", async () => {
    const s = await seed();
    await handle.db.update(property).set({ plan: "business" }).where(eq(property.id, s.propertyId));
    await onPlan(s, { aiReplyMonthlyLimit: 500 });
    await used(s, 50);
    const charge = await handle.db.execute<{ id: string }>(sql`
      INSERT INTO plan_charge (workspace_id, month, currency, total_cents, status,
        first_attempt_on, failed_on)
      VALUES (${s.workspaceId}, '2026-01', 'USD', 1000, 'failed', '2026-02-01', '2026-02-08')
      RETURNING id`);
    const held = deps();
    expect(await run(s, held.deps, await guestSays(s, "¿A qué hora es la salida?"))).toBe("held");
    expect(methods(held.llm)).toEqual([]);
    expect((await stateOf(s)).conv.reason).toBe("monthly_limit");

    // Waived, the cap is the account's own again (a held conversation waits for the host).
    await handle.db.execute(sql`UPDATE plan_charge
      SET status = 'waived', resolved_on = '2026-02-10', waived_by = ${s.ownerId},
          waived_note = 'prueba' WHERE id = ${charge.rows[0]!.id}`);
    await handle.db
      .update(conversation)
      .set({ status: "open", needsHostReason: null })
      .where(eq(conversation.id, s.conversationId));
    expect(await run(s, deps().deps, await guestSays(s, "¿A qué hora es la salida?"))).toBe(
      "answered",
    );
  });

  it("names the monthly limit when the daily budget is also reached", async () => {
    const s = await seed({ propertyLimit: 1 });
    await onPlan(s, { aiReplyMonthlyLimit: 1 });
    await handle.db.insert(chatUsageDaily).values({
      workspaceId: s.workspaceId,
      propertyId: s.propertyId,
      day: sql`(now() AT TIME ZONE 'America/Costa_Rica')::date`,
      replies: 1,
    });
    const id = await guestSays(s, "¿A qué hora es la salida?");
    expect(await run(s, deps().deps, id)).toBe("held");
    expect((await stateOf(s)).conv.reason).toBe("monthly_limit");
  });
});

describe("assistant tests at the monthly limit (spec 032b Q10)", () => {
  it("still answers a test and counts no reply", async () => {
    const s = await seed();
    await used(s, 50);
    const { deps: d, llm } = deps();
    const [test] = await handle.db
      .insert(assistantTest)
      .values({
        workspaceId: s.workspaceId,
        propertyId: s.propertyId,
        createdBy: s.ownerId,
        question: "¿A qué hora es la salida?",
        language: "es",
      })
      .returning({ id: assistantTest.id });
    expect(await runAssistantTest(d, { testId: test!.id, workspaceId: s.workspaceId })).toBe(
      "sent",
    );
    expect(methods(llm).length).toBeGreaterThan(0);
    const [usage] = await handle.db
      .select({ replies: chatUsageDaily.replies })
      .from(chatUsageDaily)
      .where(eq(chatUsageDaily.propertyId, s.propertyId));
    expect(usage?.replies).toBe(50);
  });
});

async function topUp(
  s: Seeded,
  granted: number,
  values: Partial<typeof aiTopUp.$inferInsert> = {},
) {
  const [row] = await handle.db
    .insert(aiTopUp)
    .values({ workspaceId: s.workspaceId, repliesGranted: granted, note: "prueba", ...values })
    .returning({ id: aiTopUp.id });
  return row!.id;
}

async function topUpUsed(id: string): Promise<number> {
  const [row] = await handle.db
    .select({ used: aiTopUp.repliesUsed })
    .from(aiTopUp)
    .where(eq(aiTopUp.id, id));
  return row?.used ?? -1;
}

async function topUpRepliesToday(s: Seeded): Promise<number> {
  const [row] = await handle.db
    .select({ n: sql<number>`coalesce(sum(${chatUsageDaily.topUpReplies}), 0)::int` })
    .from(chatUsageDaily)
    .where(eq(chatUsageDaily.workspaceId, s.workspaceId));
  return Number(row?.n ?? 0);
}

describe("top-ups after the month's allowance (feature 019 US3)", () => {
  it("answers from a top-up, counts it, and pauses when it runs out", async () => {
    const s = await seed();
    await used(s, 50);
    const id = await topUp(s, 1);
    const first = await guestSays(s, "¿A qué hora es la salida?");
    expect(await run(s, deps().deps, first)).toBe("answered");
    expect(await topUpUsed(id)).toBe(1);
    expect(await topUpRepliesToday(s)).toBe(1);

    const second = await guestSays(s, "¿Hay parqueo?");
    const { deps: d, llm } = deps();
    expect(await run(s, d, second)).toBe("held");
    expect(methods(llm)).toEqual([]);
    expect((await stateOf(s)).conv.reason).toBe("monthly_limit");
    expect(await topUpUsed(id)).toBe(1);
  });

  it("uses the month first, then the oldest top-up, and ignores expired ones", async () => {
    const s = await seed();
    await used(s, 49);
    const expired = await topUp(s, 5, {
      createdAt: sql`now() - interval '13 months'`,
      expiresAt: sql`now() - interval '1 month'`,
    });
    const older = await topUp(s, 1, { createdAt: sql`now() - interval '2 days'` });
    const newer = await topUp(s, 1);

    const first = await guestSays(s, "¿A qué hora es la salida?");
    expect(await run(s, deps().deps, first)).toBe("answered");
    // Reply 50 of 50: still the month's allowance.
    expect([await topUpUsed(older), await topUpUsed(newer)]).toEqual([0, 0]);

    const second = await guestSays(s, "¿Y a qué hora es la entrada?");
    // Answered or handed off (spec 025): either way a model reply, paid from the oldest top-up.
    const next = deps();
    await run(s, next.deps, second);
    expect(methods(next.llm).length).toBeGreaterThan(0);
    expect([await topUpUsed(older), await topUpUsed(newer)]).toEqual([1, 0]);
    expect(await topUpUsed(expired)).toBe(0);
  });

  it("never draws assistant tests from a top-up (spec 032b Q10)", async () => {
    const s = await seed();
    await used(s, 50);
    const id = await topUp(s, 2);
    const { deps: d } = deps();
    const [test] = await handle.db
      .insert(assistantTest)
      .values({
        workspaceId: s.workspaceId,
        propertyId: s.propertyId,
        createdBy: s.ownerId,
        question: "¿A qué hora es la salida?",
        language: "es",
      })
      .returning({ id: assistantTest.id });
    expect(await runAssistantTest(d, { testId: test!.id, workspaceId: s.workspaceId })).toBe(
      "sent",
    );
    expect(await topUpUsed(id)).toBe(0);
  });
});

/**
 * Makes the fixture's workspace the public example's: its house on Business and the example stay,
 * which the fixture's conversation is on. Returns the stay, to delete after the test.
 */
async function asExample(s: Seeded): Promise<string> {
  await handle.db.update(property).set({ plan: "business" }).where(eq(property.id, s.propertyId));
  const [row] = await handle.db
    .insert(stay)
    .values({
      workspaceId: s.workspaceId,
      propertyId: s.propertyId,
      source: "manual",
      checkInDate: "2026-11-21",
      checkoutDate: "2027-12-21",
      channel: "Directo",
      publicExample: true,
    })
    .returning({ id: stay.id });
  await handle.db
    .update(conversation)
    .set({ stayId: row!.id })
    .where(eq(conversation.id, s.conversationId));
  return row!.id;
}

/** Another device's conversation on the same house and stay. */
async function otherDevice(s: Seeded, stayId: string): Promise<Seeded> {
  const [row] = await handle.db
    .insert(conversation)
    .values({
      workspaceId: s.workspaceId,
      propertyId: s.propertyId,
      cookieHash: randomUUID().replaceAll("-", "").padEnd(64, "0"),
      language: "es",
      stayId,
    })
    .returning({ id: conversation.id });
  return { ...s, conversationId: row!.id };
}

async function monthReplies(s: Seeded): Promise<number> {
  const [row] = await handle.db
    .select({ n: sql<number>`coalesce(sum(${chatUsageDaily.replies}), 0)::int` })
    .from(chatUsageDaily)
    .where(eq(chatUsageDaily.workspaceId, s.workspaceId));
  return Number(row?.n ?? 0);
}

/**
 * Spec 039 (the founder's decision of 2026-12-21): the public example's workspace gets at most 200
 * AI replies a month, a hard ceiling that no custom cap, pack or replies given by staff lift.
 */
describe("the public example's month ceiling (spec 039)", () => {
  it("answers past it with the fixed text and no model call, whatever the caps and top-ups", async () => {
    const s = await seed();
    const exampleId = await asExample(s);
    try {
      await onPlan(s, { aiReplyMonthlyLimit: 1000 });
      const pack = await topUp(s, 100, { note: "Paquete de prueba" });
      const given = await topUp(s, 500, { note: "Respuestas de prueba dadas por Guidesk" });
      await used(s, EXAMPLE_STAY.repliesPerMonth);
      const id = await guestSays(s, "¿A qué hora es la salida?");
      const { deps: d, llm, emails, pushes } = deps();
      expect(await run(s, d, id)).toBe("held");
      expect(methods(llm)).toEqual([]);
      expect((await assistantMessages(s)).at(-1)).toMatchObject({
        kind: "pause",
        body: EXAMPLE_STAY_CHAT_LIMIT_TEXT.month.es,
      });
      // Nothing counted, no top-up spent, and no one notified.
      expect(await monthReplies(s)).toBe(EXAMPLE_STAY.repliesPerMonth);
      expect([await topUpUsed(pack), await topUpUsed(given)]).toEqual([0, 0]);
      expect(emails).toEqual([]);
      expect(pushes).toEqual([]);
    } finally {
      // One example stay per database: leave none for the other tests.
      await handle.db.delete(stay).where(eq(stay.id, exampleId));
    }
  });

  it("counts a reply before its model call, so two at once from 199 give one answer", async () => {
    const s = await seed();
    const exampleId = await asExample(s);
    try {
      const pack = await topUp(s, 100, { note: "Paquete de prueba" });
      await used(s, EXAMPLE_STAY.repliesPerMonth - 1);
      const other = await otherDevice(s, exampleId);
      const asked = [
        { s, id: await guestSays(s, "¿A qué hora es la salida?"), run: deps({ delayMs: 200 }) },
        { s: other, id: await guestSays(other, "¿Hay parqueo?"), run: deps({ delayMs: 200 }) },
      ];
      await Promise.all(asked.map((entry) => run(entry.s, entry.run.deps, entry.id)));
      const answered = asked.filter((entry) => methods(entry.run.llm).length > 0);
      expect(answered).toHaveLength(1);
      const stopped = asked.find((entry) => methods(entry.run.llm).length === 0)!;
      expect((await assistantMessages(stopped.s)).at(-1)).toMatchObject({
        kind: "pause",
        body: EXAMPLE_STAY_CHAT_LIMIT_TEXT.month.es,
      });
      // The answer was reply 200, counted once; the pack is untouched.
      expect(await monthReplies(s)).toBe(EXAMPLE_STAY.repliesPerMonth);
      expect(await topUpUsed(pack)).toBe(0);
    } finally {
      await handle.db.delete(stay).where(eq(stay.id, exampleId));
    }
  });
});

describe("the reply month in Costa Rica time (spec 035 FR-037)", () => {
  const usage = {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    costUsdMicros: 100,
  };

  it("counts a reply at 31 Dec 21:00 in Costa Rica (1 Jan 03:00 UTC) in December", async () => {
    const s = await seed();
    await used(s, 49, sql`'2026-12-01'::date`);
    await recordUsage(handle.db, s.workspaceId, s.propertyId, usage, new Date("2027-01-01T03:00Z"));
    const [row] = await handle.db
      .select({ day: chatUsageDaily.day, replies: chatUsageDaily.replies })
      .from(chatUsageDaily)
      .where(
        and(eq(chatUsageDaily.propertyId, s.propertyId), eq(chatUsageDaily.day, "2026-12-31")),
      );
    expect(row).toEqual({ day: "2026-12-31", replies: 1 });
    // At 23:59 in Costa Rica the reply is today's and December is at its cap of 50.
    expect(
      await usageToday(handle.db, s.workspaceId, s.propertyId, new Date("2027-01-01T05:59Z")),
    ).toMatchObject({ property: 1, workspace: 1, month: 50 });
    // On 1 January at 00:30 in Costa Rica a new day and month start: the chat answers again.
    expect(
      await usageToday(handle.db, s.workspaceId, s.propertyId, new Date("2027-01-01T06:30Z")),
    ).toMatchObject({ property: 0, workspace: 0, month: 0 });
  });
});
