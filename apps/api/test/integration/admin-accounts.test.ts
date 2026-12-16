import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { AccountDetail, AccountList, AdminSettings } from "@guidesk/contracts";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { systemQuery } from "./helpers.js";
import { newOwner } from "./invitation-helpers.js";
import { insertProperty } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Host accounts from the admin portal (spec 027 T047, FR-030 to FR-034, FR-036): totals and pages
 * of 25, search by name and member email with `%` and `_` taken literally, the statuses, each
 * house's plan, the reply cap, volume prices and the plan for extra houses with a note and the
 * moment the staff member saw (spec 034a US2), top-ups and their correction (the cases of the
 * removed `plan-cli.test.ts`), each with an admin record and a security event carrying the staff
 * actor, and the AI-help cap setting. Fictional accounts only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff = "";
let staffUserId = "";
let workspaceId = "";
let ownerEmail = "";
const tag = `acc${Date.now().toString(36)}`;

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
  await db.query(`UPDATE workspace SET name = $1 WHERE id = $2`, [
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
      mix: { free: 0, pro: 0, business: 0 },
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

    // V1 FD 39: the filter lists exactly the accounts whose status reads «Llegó al tope», for the
    // plans' cap, the custom one and a top-up.
    const usage = async (label: string, plan: string | null, replies: number) => {
      const id = (await newOwner(ctx, `${tag}-cap-${label}`)).workspaceId;
      const house = await insertProperty(db, id, { name: `Cabina ${label}` });
      await db.query(
        plan
          ? `UPDATE property SET plan = $2 WHERE id = $1`
          : `UPDATE property SET status = 'removed', removed_at = now(),
               purge_after = now() + interval '30 days' WHERE id = $1`,
        plan ? [house, plan] : [house],
      );
      await db.query(
        `INSERT INTO chat_usage_daily (workspace_id, property_id, day, replies)
         VALUES ($1, $2, current_date, $3)`,
        [id, house, replies],
      );
      return id;
    };
    const free = await usage("free", "free", 50);
    const freeBelow = await usage("free-menos", "free", 49);
    const noHouse = await usage("sin-casa", null, 50);
    const pro = await usage("pro", "pro", 100);
    const proBelow = await usage("pro-menos", "pro", 99);
    const business = await usage("business", "business", 200);
    const toppedUp = await usage("recarga", "free", 50);
    const added = await adminCall(ctx, staff, "POST", `/accounts/${toppedUp}/top-ups`, {
      replies: 5,
      note: "Recarga de prueba",
    });
    expect(added.statusCode, added.body).toBeLessThan(300);
    // After a failed charge every account has the Free replies, whatever its plans are.
    const unpaid = await usage("cobro", "pro", 50);
    await db.query(
      `INSERT INTO plan_charge (workspace_id, month, currency, total_cents, status, failed_on)
       VALUES ($1, '2026-11', 'USD', 500, 'failed', current_date)`,
      [unpaid],
    );
    const atCap = (
      await adminCall(ctx, staff, "GET", `/accounts?q=${tag}-cap&status=at_cap`)
    ).json<AccountList>();
    expect(new Set(atCap.items.map((item) => item.workspaceId))).toEqual(
      new Set([capped, free, noHouse, pro, business, unpaid]),
    );
    expect(atCap.items.every((item) => item.status === "at_cap")).toBe(true);
    expect(atCap.totals.accounts).toBe(6);
    for (const id of [freeBelow, proBelow, toppedUp]) {
      expect((await account(id)).status).toBe("ok");
    }

    await db.query(`UPDATE workspace SET demo = true WHERE id = $1`, [capped]);
    expect((await account(capped)).status).toBe("demo");
    // Spec 035 FR-012: the list and its totals leave demo out unless «Incluir demo» is ticked.
    const q = encodeURIComponent(`${tag}-cap`);
    const real = (await adminCall(ctx, staff, "GET", `/accounts?q=${q}`)).json<AccountList>();
    expect(real.items.map((item) => item.workspaceId)).not.toContain(capped);
    expect(real.totals.accounts).toBe(real.items.length);
    const withDemo = (
      await adminCall(ctx, staff, "GET", `/accounts?q=${q}&includeDemo=true`)
    ).json<AccountList>();
    expect(withDemo.items.map((item) => item.workspaceId)).toContain(capped);
    expect(withDemo.totals.accounts).toBe(withDemo.items.length);
  });

  it("sets each house's plan, the cap, prices and extra houses, refusing a stale page", async () => {
    const first = await insertProperty(db, workspaceId, { name: "Casa Uno" });
    const second = await insertProperty(db, workspaceId, { name: "Casa Dos" });
    const opened = await account();
    expect(opened).toMatchObject({
      houses: [
        { id: first, name: "Casa Uno", plan: "free", status: "active" },
        { id: second, name: "Casa Dos", plan: "free", status: "active" },
      ],
      custom: { aiReplies: null },
      prices: { proCents: null, businessCents: null },
      extraPropertyPlan: null,
      limits: { aiReplies: 50 },
      totalCents: 0,
      changedAt: null,
    });
    const body = {
      properties: [{ propertyId: first, plan: "pro" }],
      aiReplies: 2000,
      proPriceCents: 400,
      businessPriceCents: null,
      extraPropertyPlan: "pro",
      note: "Socio piloto",
      expectedChangedAt: null,
    };
    const changed = await adminCall(ctx, staff, "PUT", `/accounts/${workspaceId}/plan`, body);
    expect(changed.statusCode, changed.body).toBe(200);
    const saved = changed.json<AccountDetail>();
    expect(saved).toMatchObject({
      mix: { free: 1, pro: 1, business: 0 },
      custom: { aiReplies: 2000 },
      prices: { proCents: 400, businessCents: null },
      extraPropertyPlan: "pro",
      limits: { aiReplies: 2000 },
      totalCents: 400,
      planNote: "Socio piloto",
    });
    expect(saved.houses.find((house) => house.id === first)?.plan).toBe("pro");
    expect(saved.changedAt).not.toBeNull();

    // A page opened before that save is refused (FR-040).
    const stale = await adminCall(ctx, staff, "PUT", `/accounts/${workspaceId}/plan`, {
      ...body,
      note: "Otro cambio",
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ code: "plan_changed" });

    // A third active Free house is refused, and nothing of the save is kept.
    const third = await insertProperty(db, workspaceId, { name: "Casa Tres" });
    const crowded = await adminCall(ctx, staff, "PUT", `/accounts/${workspaceId}/plan`, {
      ...body,
      properties: [{ propertyId: first, plan: "free" }],
      aiReplies: 10,
      expectedChangedAt: saved.changedAt,
    });
    expect(crowded.statusCode).toBe(409);
    expect(crowded.json()).toMatchObject({ code: "free_limit_reached" });
    expect((await account()).custom.aiReplies).toBe(2000);
    await db.query(`DELETE FROM property WHERE id = $1`, [third]);

    // A house of another account is not found, and changes nothing.
    const other = await newOwner(ctx, `${tag}-other`);
    const foreign = await insertProperty(db, other.workspaceId);
    const notMine = await adminCall(ctx, staff, "PUT", `/accounts/${workspaceId}/plan`, {
      ...body,
      properties: [{ propertyId: foreign, plan: "business" }],
      expectedChangedAt: saved.changedAt,
    });
    expect(notMine.statusCode).toBe(404);
    const { rows: foreignRows } = await db.query(`SELECT plan FROM property WHERE id = $1`, [
      foreign,
    ]);
    expect(foreignRows).toEqual([{ plan: "free" }]);

    const tooMany = Array.from({ length: 201 }, () => ({
      propertyId: "00000000-0000-4000-8000-000000000000",
      plan: "pro",
    }));
    for (const bad of [
      { note: "" },
      { note: "x".repeat(201) },
      { aiReplies: 0 },
      { proPriceCents: 100_001 },
      { businessPriceCents: -1 },
      { extraPropertyPlan: "free" },
      { properties: [{ propertyId: first, plan: "enterprise" }] },
      { properties: tooMany },
      { expectedChangedAt: "ayer" },
      { plan: "pro" },
    ]) {
      const refused = await adminCall(ctx, staff, "PUT", `/accounts/${workspaceId}/plan`, {
        ...body,
        expectedChangedAt: saved.changedAt,
        ...bad,
      });
      expect(refused.statusCode, JSON.stringify(bad).slice(0, 80)).toBe(422);
    }
    expect(await lastRecord("account.plan_changed")).toMatchObject({
      staff_user_id: staffUserId,
      target_id: workspaceId,
      before: {
        plans: { [first]: "free" },
        aiReplies: null,
        proPriceCents: null,
        businessPriceCents: null,
        extraPropertyPlan: null,
      },
      after: {
        plans: { [first]: "pro" },
        aiReplies: 2000,
        proPriceCents: 400,
        businessPriceCents: null,
        extraPropertyPlan: "pro",
        note: "Socio piloto",
      },
    });
    expect(await lastEvent("workspace.plan_changed")).toMatchObject({
      actor_user_id: staffUserId,
      metadata: { free: 1, pro: 1, business: 0, aiReplies: 2000, extra: "pro" },
    });
    const missing = await adminCall(
      ctx,
      staff,
      "PUT",
      "/accounts/00000000-0000-4000-8000-000000000000/plan",
      { ...body, properties: [] },
    );
    expect(missing.statusCode).toBe(404);

    // A swap in one save commits: Pro to Free and Free to Pro never counts 3 Free on the way.
    await insertProperty(db, workspaceId, { name: "Casa Cuatro" });
    const swapped = await adminCall(ctx, staff, "PUT", `/accounts/${workspaceId}/plan`, {
      ...body,
      properties: [
        { propertyId: first, plan: "free" },
        { propertyId: second, plan: "pro" },
      ],
      note: "Cambio de casa",
      expectedChangedAt: saved.changedAt,
    });
    expect(swapped.statusCode, swapped.body).toBe(200);
    expect(swapped.json<AccountDetail>().mix).toEqual({ free: 2, pro: 1, business: 0 });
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
