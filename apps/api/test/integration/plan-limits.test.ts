import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { property, withRlsContext, type DbHandle } from "@guidesk/db";
import { REQUEST_DB_HANDLE } from "../../src/database/database.module.js";
import { PropertyLimitService } from "../../src/properties/property-limit.service.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { api, invitationsUrl, invitationTokenFor, newOwner } from "./invitation-helpers.js";
import { READY_FACTS } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Houses follow their plans (spec 034a US3, FR-002, FR-003, FR-005; feature 011 US2, T011): at
 * most 2 active Free houses, refused with `{limit, used}`; houses after the Free ones take the
 * account's plan for extra houses, or none can be added; removed houses don't count; racing
 * requests never pass the limit; an account that loses its extra-house plan keeps every house;
 * invitations have no seat limit. Synthetic data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let limits: PropertyLimitService;
let requestDb: DbHandle;

beforeAll(async () => {
  // The second-factor threshold (FR-048) is covered elsewhere; a fixed count keeps it out.
  ctx = await createTestApp(inject("databaseUrl"), {}, { propertyCount: 0 });
  db = systemQuery(inject("databaseUrl"));
  limits = ctx.app.get(PropertyLimitService);
  requestDb = ctx.app.get<DbHandle>(REQUEST_DB_HANDLE);
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

/** A new owner whose account adds houses after the Free ones on `extra` (none by default). */
async function ownerOn(prefix: string, extra: "pro" | "business" | null = null) {
  const created = await newOwner(ctx, prefix);
  await db.query(`UPDATE workspace SET extra_property_plan = $2 WHERE id = $1`, [
    created.workspaceId,
    extra,
  ]);
  const { rows } = await db.query<{ user_id: string }>(
    `SELECT user_id FROM membership WHERE workspace_id = $1 AND role = 'owner'`,
    [created.workspaceId],
  );
  return { ...created, userId: rows[0]!.user_id };
}

async function insertProperty(
  workspaceId: string,
  status: "active" | "removed" = "active",
  plan: "free" | "pro" | "business" = "free",
) {
  await db.query(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, status, removed_at, purge_after, plan)
     VALUES ($1, $2, '{es}', 'needs_details', 'manual', $3,
       CASE WHEN $3 = 'removed' THEN now() END, CASE WHEN $3 = 'removed' THEN now() + interval '30 days' END, $4)`,
    [workspaceId, `Casa ${randomUUID().slice(0, 8)}`, status, plan],
  );
}

const invite = (owner: { cookie: string; workspaceId: string }, email = uniqueEmail("plan-inv")) =>
  api(ctx, "POST", invitationsUrl(owner.workspaceId), owner.cookie, { email, role: "agent" });

const slot = (owner: { userId: string; workspaceId: string }, count = 1, capped = false) =>
  withRlsContext(requestDb.db, { userId: owner.userId, workspaceId: owner.workspaceId }, (tx) =>
    limits.withCreationSlot(tx, owner.workspaceId, count, { capped }),
  );

const limitsOf = async (owner: { cookie: string; workspaceId: string }) =>
  (
    await api(ctx, "GET", `/api/v1/workspaces/${owner.workspaceId}/properties/limits`, owner.cookie)
  ).json() as { limit: number | null; used: number; extractionLimit: number };

describe("houses follow their plans (spec 034a FR-002, FR-003)", () => {
  it("refuses a third active Free house with the limit and usage", async () => {
    const ana = await ownerOn("plan-free-props");
    await insertProperty(ana.workspaceId);
    await insertProperty(ana.workspaceId);
    await insertProperty(ana.workspaceId, "removed");
    await insertProperty(ana.workspaceId, "active", "pro");
    const refused = await api(
      ctx,
      "POST",
      `/api/v1/workspaces/${ana.workspaceId}/properties`,
      ana.cookie,
      { ...READY_FACTS, name: "Casa Tercera" },
    );
    expect(refused.statusCode, refused.body).toBe(409);
    expect(refused.json()).toMatchObject({ code: "plan_limit_reached", limit: 2, used: 2 });
    // 2 Free and 1 Pro: sized by the active houses plus 2, so 2 × 5 = 10 extractions.
    expect(await limitsOf(ana)).toMatchObject({ limit: 2, used: 2, extractionLimit: 10 });
  });

  it("adds houses after the Free ones on the plan for extra houses, imports included", async () => {
    const pro = await ownerOn("plan-pro-props", "pro");
    await insertProperty(pro.workspaceId);
    await insertProperty(pro.workspaceId);
    await insertProperty(pro.workspaceId, "active", "pro");
    await insertProperty(pro.workspaceId, "active", "pro");
    const capped = await slot(pro, 30, true);
    expect(capped).toHaveLength(30);
    expect(new Set(capped)).toEqual(new Set(["pro"]));
    await expect(slot(pro, 30)).resolves.toHaveLength(30);
    const created = await api(
      ctx,
      "POST",
      `/api/v1/workspaces/${pro.workspaceId}/properties`,
      pro.cookie,
      { ...READY_FACTS, name: "Casa Quinta" },
    );
    expect(created.statusCode, created.body).toBe(201);
    const { rows } = await db.query<{ plan: string }>(`SELECT plan FROM property WHERE id = $1`, [
      (created.json() as { id: string }).id,
    ]);
    expect(rows[0]!.plan).toBe("pro");
    // No Free limit with extra houses; derived limits by active houses plus 2: 2 × 7 = 14.
    expect(await limitsOf(pro)).toMatchObject({ limit: null, used: 2, extractionLimit: 14 });
  });

  it("lets exactly one of 10 racing creations take the last Free place", async () => {
    const ana = await ownerOn("plan-race");
    await insertProperty(ana.workspaceId);
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        withRlsContext(
          requestDb.db,
          { userId: ana.userId, workspaceId: ana.workspaceId },
          async (tx) => {
            const [plan] = await limits.withCreationSlot(tx, ana.workspaceId, 1);
            await tx.insert(property).values({
              workspaceId: ana.workspaceId,
              name: "Casa carrera",
              guideLanguages: ["es"],
              setupStatus: "needs_details",
              source: "manual",
              plan,
            });
          },
        ),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const { rows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM property WHERE workspace_id = $1 AND status = 'active'`,
      [ana.workspaceId],
    );
    expect(rows[0]!.n).toBe(2);
  });

  it("keeps every house when staff remove the plan for extra houses, and adds none", async () => {
    const ana = await ownerOn("plan-downgrade-props", "pro");
    await insertProperty(ana.workspaceId);
    await insertProperty(ana.workspaceId);
    await insertProperty(ana.workspaceId, "active", "pro");
    await insertProperty(ana.workspaceId, "active", "pro");
    await db.query(`UPDATE workspace SET extra_property_plan = NULL WHERE id = $1`, [
      ana.workspaceId,
    ]);
    const list = await api(
      ctx,
      "GET",
      `/api/v1/workspaces/${ana.workspaceId}/properties`,
      ana.cookie,
    );
    expect((list.json() as { items: unknown[] }).items).toHaveLength(4);
    await expect(slot(ana)).rejects.toMatchObject({ code: "plan_limit_reached" });
  });
});

describe("invitations have no seat limit (spec 034a FR-005)", () => {
  it("lets a Free account invite a team", async () => {
    const ana = await ownerOn("plan-free-seats");
    for (let i = 0; i < 5; i += 1) expect((await invite(ana)).statusCode).toBe(201);
    const list = await api(ctx, "GET", invitationsUrl(ana.workspaceId), ana.cookie);
    expect(list.json()).toEqual({ invitations: expect.any(Array) });
    expect((list.json() as { invitations: unknown[] }).invitations).toHaveLength(5);
  });

  it("still sends one invitation when 10 requests invite the same address at once", async () => {
    const ana = await ownerOn("plan-invite-race");
    const email = uniqueEmail("plan-same");
    const results = await Promise.all(Array.from({ length: 10 }, () => invite(ana, email)));
    expect(results.filter((r) => r.statusCode === 201)).toHaveLength(1);
    expect(results.filter((r) => r.statusCode === 409)).toHaveLength(9);
  });

  it("honors a pending invitation", async () => {
    const ana = await ownerOn("plan-seat-kept");
    const email = uniqueEmail("plan-kept");
    expect((await invite(ana, email)).statusCode).toBe(201);
    const token = invitationTokenFor(ctx, email);
    const cookie = await signIn(ctx, email, { cookie: `guidesk.invite=${token}` });
    const accepted = await api(ctx, "POST", `/api/v1/invitations/${token}/accept`, cookie);
    expect(accepted.statusCode, accepted.body).toBe(200);
    const members = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM membership WHERE workspace_id = $1`,
      [ana.workspaceId],
    );
    expect(members.rows[0]!.n).toBe(2);
  });
});
