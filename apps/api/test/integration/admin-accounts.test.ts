import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { AccountDetail, AccountList, AdminSettings } from "@guidesk/contracts";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { systemQuery } from "./helpers.js";
import { newOwner } from "./invitation-helpers.js";
import { insertProperty } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Host accounts from the admin portal (spec 027 T047, FR-030 to FR-034, FR-036): totals and pages
 * of 25, search by name and member email with `%` and `_` taken literally, the statuses, plan and
 * custom limits with a note and the plan the staff member saw, top-ups and their correction (the
 * cases of the removed `plan-cli.test.ts`), each with an admin record and a security event carrying
 * the staff actor, and the AI-help cap setting. Fictional accounts only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff = "";
let staffUserId = "";
let workspaceId = "";
let ownerEmail = "";
const tag = `acc${Date.now().toString(36)}`;
const NO_CUSTOM = { properties: null, seats: null, aiReplies: null };

async function account(id = workspaceId): Promise<AccountDetail> {
  const response = await adminCall(ctx, staff, "GET", `/accounts/${id}`);
  expect(response.statusCode, response.body).toBe(200);
  return response.json<AccountDetail>();
}

async function lastRecord(action: string) {
  const { rows } = await db.query<{
    staff_user_id: string;
    target_id: string;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
  }>(
    `SELECT staff_user_id, target_id, before, after FROM admin_action
      WHERE action = $1 ORDER BY created_at DESC LIMIT 1`,
    [action],
  );
  return rows[0];
}

async function lastEvent(type: string) {
  const { rows } = await db.query<{ actor_user_id: string; metadata: Record<string, unknown> }>(
    `SELECT actor_user_id, metadata FROM security_event
      WHERE workspace_id = $1 AND type = $2 ORDER BY occurred_at DESC LIMIT 1`,
    [workspaceId, type],
  );
  return rows[0];
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  const member = await staffAccount(ctx, db, { passkey: true });
  staff = member.cookie;
  staffUserId = member.userId;
  const owner = await newOwner(ctx, `${tag}-owner`);
  ownerEmail = owner.email;
  workspaceId = owner.workspaceId;
  // newOwner gives the workspace room for a team; this account starts on the plan's limits.
  await db.query(`UPDATE workspace SET name = $1, seat_limit = NULL WHERE id = $2`, [
    `Casa ${tag} 50%_off`,
    workspaceId,
  ]);
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("admin accounts (T047)", () => {
  it("lists accounts with totals and finds one by name or member email, literally", async () => {
    const all = (await adminCall(ctx, staff, "GET", "/accounts")).json<AccountList>();
    expect(all.pageSize).toBe(25);
    expect(all.totals.accounts).toBeGreaterThanOrEqual(1);
    expect(all.items.length).toBeLessThanOrEqual(25);

    const byName = (
      await adminCall(ctx, staff, "GET", `/accounts?q=${encodeURIComponent(`${tag} 50%_`)}`)
    ).json<AccountList>();
    expect(byName.items.map((item) => item.workspaceId)).toEqual([workspaceId]);
    expect(byName.items[0]).toMatchObject({
      ownerEmail,
      plan: "free",
      properties: 0,
      status: "ok",
      replies: { used: 0 },
    });
    expect(byName.totals).toEqual({ accounts: 1, properties: 0 });

    const wildcard = (
      await adminCall(ctx, staff, "GET", `/accounts?q=${encodeURIComponent(`${tag}_50`)}`)
    ).json<AccountList>();
    expect(wildcard.items).toEqual([]);
    const byEmail = (
      await adminCall(
        ctx,
        staff,
        "GET",
        `/accounts?q=${encodeURIComponent(ownerEmail.toUpperCase())}`,
      )
    ).json<AccountList>();
    expect(byEmail.items.map((item) => item.workspaceId)).toEqual([workspaceId]);
    expect((await adminCall(ctx, staff, "GET", `/accounts?q=${"x".repeat(101)}`)).statusCode).toBe(
      422,
    );
    expect((await adminCall(ctx, staff, "GET", "/accounts?page=0")).statusCode).toBe(422);
  });

  it("marks demo accounts and accounts at their monthly cap", async () => {
    const capped = (await newOwner(ctx, `${tag}-cap`)).workspaceId;
    await db.query(`UPDATE workspace SET ai_reply_monthly_limit = 3 WHERE id = $1`, [capped]);
    const propertyId = await insertProperty(db, capped, { name: "Cabina Tope" });
    await db.query(
      `INSERT INTO chat_usage_daily (workspace_id, property_id, day, replies)
       VALUES ($1, $2, current_date, 3)`,
      [capped, propertyId],
    );
    expect((await account(capped)).status).toBe("at_cap");
    await db.query(`UPDATE workspace SET demo = true WHERE id = $1`, [capped]);
    expect((await account(capped)).status).toBe("demo");
  });

  it("changes the plan and custom limits with a note, refusing a stale plan", async () => {
    const changed = await adminCall(ctx, staff, "PUT", `/accounts/${workspaceId}/plan`, {
      plan: "pro",
      custom: { properties: null, seats: 10, aiReplies: 2000 },
      note: "Socio piloto",
      expected: { plan: "free", custom: NO_CUSTOM },
    });
    expect(changed.statusCode, changed.body).toBe(200);
    expect(changed.json<AccountDetail>()).toMatchObject({
      plan: "pro",
      custom: { properties: null, seats: 10, aiReplies: 2000 },
      limits: { seats: 10, aiReplies: 2000 },
      planNote: "Socio piloto",
    });
    const stale = await adminCall(ctx, staff, "PUT", `/accounts/${workspaceId}/plan`, {
      plan: "business",
      custom: { properties: null, seats: null, aiReplies: null },
      note: "Otro cambio",
      expected: { plan: "free", custom: NO_CUSTOM },
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ code: "plan_changed" });
    // Same plan, but the limits changed since the page was opened: refused too (FR-040).
    const staleLimits = await adminCall(ctx, staff, "PUT", `/accounts/${workspaceId}/plan`, {
      plan: "pro",
      custom: { properties: 3, seats: 10, aiReplies: 2000 },
      note: "Otro cambio",
      expected: { plan: "pro", custom: NO_CUSTOM },
    });
    expect(staleLimits.statusCode).toBe(409);
    expect(staleLimits.json()).toMatchObject({ code: "plan_changed" });
    for (const bad of [
      { note: "" },
      { note: "x".repeat(201) },
      { custom: { properties: 0, seats: null, aiReplies: null } },
      { plan: "enterprise" },
    ]) {
      const refused = await adminCall(ctx, staff, "PUT", `/accounts/${workspaceId}/plan`, {
        plan: "pro",
        custom: { properties: null, seats: null, aiReplies: null },
        note: "ok",
        expected: { plan: "pro", custom: { properties: null, seats: 10, aiReplies: 2000 } },
        ...bad,
      });
      expect(refused.statusCode, JSON.stringify(bad)).toBe(422);
    }
    expect(await lastRecord("account.plan_changed")).toMatchObject({
      staff_user_id: staffUserId,
      target_id: workspaceId,
      before: { plan: "free", seats: null, aiReplies: null },
      after: { plan: "pro", seats: 10, aiReplies: 2000, note: "Socio piloto" },
    });
    expect(await lastEvent("workspace.plan_changed")).toMatchObject({
      actor_user_id: staffUserId,
      metadata: { from: "free", to: "pro", seats: 10, aiReplies: 2000, properties: "plan" },
    });
    const missing = await adminCall(
      ctx,
      staff,
      "PUT",
      "/accounts/00000000-0000-4000-8000-000000000000/plan",
      {
        plan: "pro",
        custom: { properties: null, seats: null, aiReplies: null },
        note: "x",
        expected: { plan: "free", custom: NO_CUSTOM },
      },
    );
    expect(missing.statusCode).toBe(404);
  });

  it("grants top-ups and lowers one, never raising it", async () => {
    const added = await adminCall(ctx, staff, "POST", `/accounts/${workspaceId}/top-ups`, {
      replies: 50,
      note: "Recarga de prueba",
    });
    expect(added.statusCode, added.body).toBe(201);
    const [topUp] = added.json<AccountDetail>().topUps;
    expect(topUp).toMatchObject({ granted: 50, remaining: 50 });
    expect(await lastRecord("account.top_up_added")).toMatchObject({
      staff_user_id: staffUserId,
      target_id: topUp!.id,
      after: { workspaceId, replies: 50, note: "Recarga de prueba", demo: false },
    });
    expect(await lastEvent("workspace.ai_top_up_added")).toMatchObject({
      actor_user_id: staffUserId,
      metadata: { replies: 50 },
    });
    for (const replies of [0, 100_001, 1.5]) {
      const refused = await adminCall(ctx, staff, "POST", `/accounts/${workspaceId}/top-ups`, {
        replies,
        note: "x",
      });
      expect(refused.statusCode).toBe(422);
    }

    const url = `/accounts/${workspaceId}/top-ups/${topUp!.id}`;
    const corrected = await adminCall(ctx, staff, "PATCH", url, { remaining: 20, note: "Error" });
    expect(corrected.statusCode, corrected.body).toBe(200);
    expect(corrected.json<AccountDetail>().topUps[0]).toMatchObject({ granted: 20, remaining: 20 });
    const raise = await adminCall(ctx, staff, "PATCH", url, { remaining: 30, note: "Subir" });
    expect(raise.statusCode).toBe(422);
    expect(raise.json()).toMatchObject({ fields: { remaining: ["not_lower"] } });
    expect(await lastRecord("account.top_up_corrected")).toMatchObject({
      before: { remaining: 50 },
      after: { remaining: 20, note: "Error" },
    });
    expect(await lastEvent("workspace.ai_top_up_corrected")).toMatchObject({
      actor_user_id: staffUserId,
      metadata: { from: 50, to: 20 },
    });
    const otherWorkspace = await adminCall(
      ctx,
      staff,
      "PATCH",
      `/accounts/00000000-0000-4000-8000-000000000000/top-ups/${topUp!.id}`,
      { remaining: 1, note: "x" },
    );
    expect(otherWorkspace.statusCode).toBe(404);
  });

  it("grants a top-up once when the portal retries it with the same key", async () => {
    const before = (await account(workspaceId)).topUps.length;
    const key = { "idempotency-key": `top-up-${tag}` };
    const body = { replies: 100, note: "Recarga reintentada" };
    const first = await adminCall(
      ctx,
      staff,
      "POST",
      `/accounts/${workspaceId}/top-ups`,
      body,
      key,
    );
    const retry = await adminCall(
      ctx,
      staff,
      "POST",
      `/accounts/${workspaceId}/top-ups`,
      body,
      key,
    );
    expect([first.statusCode, retry.statusCode]).toEqual([201, 201]);
    expect(retry.json()).toEqual(first.json());
    expect((await account(workspaceId)).topUps).toHaveLength(before + 1);
  });

  it("reads and sets the AI-help cap, with a record", async () => {
    const read = await adminCall(ctx, staff, "GET", "/settings");
    expect(read.json<AdminSettings>().aiHelpMonthlyCap).toBeGreaterThanOrEqual(1);
    const before = read.json<AdminSettings>().aiHelpMonthlyCap;
    const set = await adminCall(ctx, staff, "PUT", "/settings", { aiHelpMonthlyCap: 45 });
    expect(set.statusCode, set.body).toBe(200);
    expect(set.json<AdminSettings>()).toEqual({ aiHelpMonthlyCap: 45 });
    for (const aiHelpMonthlyCap of [0, 1001, 2.5]) {
      expect(
        (await adminCall(ctx, staff, "PUT", "/settings", { aiHelpMonthlyCap })).statusCode,
      ).toBe(422);
    }
    expect(await lastRecord("setting.ai_help_cap_changed")).toMatchObject({
      before: { aiHelpMonthlyCap: before },
      after: { aiHelpMonthlyCap: 45 },
    });
    await adminCall(ctx, staff, "PUT", "/settings", { aiHelpMonthlyCap: before });
  });

  it("refuses everyone who is not staff with a passkey", async () => {
    const owner = await newOwner(ctx, `${tag}-host`);
    const response = await adminCall(ctx, owner.cookie, "GET", "/accounts");
    expect(response.statusCode).toBe(404);
  });

  it("searches 1 000 accounts in under a second", async () => {
    await db.query(
      `INSERT INTO workspace (name) SELECT 'Carga ' || g FROM generate_series(1, 1000) AS g`,
    );
    const started = Date.now();
    const response = await adminCall(ctx, staff, "GET", "/accounts?q=Carga%209");
    expect(Date.now() - started).toBeLessThan(1000);
    expect(response.json<AccountList>().totals.accounts).toBe(111);
  });
});
