import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import type { PlanSummary, PropertyDetail, PropertyLimits } from "@guidesk/contracts";
import { afterStepUp, aHouse, resetStarts, saveCard } from "./billing-helpers.js";
import { systemQuery } from "./helpers.js";
import { READY_FACTS, seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * The owner picks each house's plan (spec 034b US2; FR-007 to FR-010, AC-SEC-002). Synthetic data.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
});

beforeEach(() => resetStarts(db));

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

const setPlan = (team: TeamWorkspace, houseId: string, plan: string, member = team.owner) =>
  wsApi(ctx, member, "PUT", team.workspaceId, `/properties/${houseId}/plan`, { plan });

const create = (team: TeamWorkspace, body: object = {}, member = team.owner) =>
  wsApi(ctx, member, "POST", team.workspaceId, "/properties", { ...READY_FACTS, ...body });

const limits = async (team: TeamWorkspace, member = team.owner) =>
  (
    await wsApi(ctx, member, "GET", team.workspaceId, "/properties/limits")
  ).json() as PropertyLimits;

async function planOf(houseId: string): Promise<string> {
  const { rows } = await db.query<{ plan: string }>(`SELECT plan FROM property WHERE id = $1`, [
    houseId,
  ]);
  return rows[0]!.plan;
}

async function passMfa(team: TeamWorkspace): Promise<void> {
  for (const { userId } of [team.owner, team.admin]) {
    await db.query(
      `INSERT INTO passkey (id, public_key, user_id, credential_id, counter, device_type, backed_up)
       VALUES ($1, 'test-key', $2, $1, 0, 'singleDevice', false)`,
      [randomUUID(), userId],
    );
    await db.query(
      `UPDATE session_assurance SET method = 'passkey', mfa_satisfied = true, strong_auth_at = now()
        WHERE user_id = $1`,
      [userId],
    );
  }
}

describe("PUT properties/:id/plan", () => {
  it("moves a house to a paid plan with a card, and the cap and the estimate follow", async () => {
    const team = await seedTeam(ctx, db, "owner-plan");
    const houseId = await aHouse(db, team.workspaceId, "free");
    const refused = await setPlan(team, houseId, "pro");
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ code: "card_required" });
    expect(await planOf(houseId)).toBe("free");

    await saveCard(ctx, team);
    const response = await setPlan(team, houseId, "pro");
    expect(response.statusCode, response.body).toBe(200);
    const summary = response.json() as PlanSummary;
    expect(summary).toMatchObject({
      properties: [{ id: houseId, plan: "pro", priceCents: 500 }],
      totalCents: 500,
      aiReplies: { limit: 100, source: "plan" },
      billing: { canRemoveCard: false, firstMonth: null },
    });
    // From today to the end of the month, at USD 5 for the whole month.
    const now = new Date(Date.now() - 6 * 3_600_000);
    const inMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
    const days = inMonth - now.getUTCDate() + 1;
    expect(summary.billing.estimate).toEqual({
      month: now.toISOString().slice(0, 7),
      totalCents: Math.round((500 * days) / inMonth),
    });
    const { rows } = await db.query(
      `SELECT actor_user_id, metadata FROM security_event
        WHERE type = 'property.plan_changed' AND target_id = $1`,
      [houseId],
    );
    expect(rows).toEqual([
      { actor_user_id: team.owner.userId, metadata: { from: "free", to: "pro" } },
    ]);
  });

  it("moves down without a card, and keeps the 2 Free houses' limit", async () => {
    const team = await seedTeam(ctx, db, "owner-down");
    await aHouse(db, team.workspaceId, "free");
    const second = await aHouse(db, team.workspaceId, "pro");
    const third = await aHouse(db, team.workspaceId, "business");
    expect((await setPlan(team, second, "free")).statusCode).toBe(200);
    const full = await setPlan(team, third, "free");
    expect(full.statusCode).toBe(409);
    expect(full.json()).toMatchObject({ code: "plan_limit_reached", limit: 2, used: 2 });
    expect(await planOf(third)).toBe("business");
  });

  it("refuses everyone but the owner, other accounts' houses, removed ones and an old sign-in", async () => {
    const team = await seedTeam(ctx, db, "owner-roles");
    const other = await seedTeam(ctx, db, "owner-roles-other");
    await saveCard(ctx, team);
    const houseId = await aHouse(db, team.workspaceId, "free");
    const foreign = await aHouse(db, other.workspaceId, "free");
    for (const member of [team.admin, team.agent]) {
      expect((await setPlan(team, houseId, "pro", member)).statusCode).toBe(403);
    }
    expect((await setPlan(team, houseId, "pro", other.owner)).statusCode).toBe(404);
    expect((await setPlan(team, foreign, "pro")).statusCode).toBe(404);
    expect((await setPlan(team, randomUUID(), "pro")).statusCode).toBe(404);
    expect((await setPlan(team, "nope", "pro")).statusCode).toBe(404);
    expect((await setPlan(team, houseId, "gold")).statusCode).toBe(422);
    await afterStepUp(async () => {
      expect((await setPlan(team, houseId, "pro")).json()).toMatchObject({
        code: "step_up_required",
      });
    });
    await db.query(
      `UPDATE property SET status = 'removed', removed_at = now(),
         purge_after = now() + interval '30 days' WHERE id = $1`,
      [houseId],
    );
    expect((await setPlan(team, houseId, "pro")).statusCode).toBe(404);
    expect([await planOf(houseId), await planOf(foreign)]).toEqual(["free", "free"]);
  });
});

describe("a new house's plan", () => {
  it("is the owner's choice with a card; without one the 034a rule stays", async () => {
    const team = await seedTeam(ctx, db, "owner-new");
    expect(await limits(team)).toMatchObject({ limit: 2, used: 0, choosePlan: false });
    expect((await create(team, { plan: "business" })).json()).toMatchObject({
      code: "card_required",
    });
    await aHouse(db, team.workspaceId, "free");
    expect((await create(team)).statusCode).toBe(201);
    expect((await create(team)).json()).toMatchObject({ code: "plan_limit_reached" });

    await saveCard(ctx, team);
    expect(await limits(team)).toMatchObject({ limit: 2, used: 2, choosePlan: true });
    expect(await limits(team, team.admin)).toMatchObject({ limit: 2, used: 2, choosePlan: false });
    const created = await create(team, { plan: "business" });
    expect(created.statusCode, created.body).toBe(201);
    expect(await planOf((created.json() as PropertyDetail).id)).toBe("business");
    // More than 2 houses need a second factor (feature 001): both people have one from here on.
    await passMfa(team);
    expect((await create(team, { plan: "free" })).json()).toMatchObject({
      code: "plan_limit_reached",
    });
    // Without a choice, and for an admin, nothing changes from 034a.
    expect((await create(team)).json()).toMatchObject({ code: "plan_limit_reached" });
    expect((await create(team, { plan: "pro" }, team.admin)).statusCode).toBe(403);
    expect((await create(team, {}, team.admin)).json()).toMatchObject({
      code: "plan_limit_reached",
    });
  });
});
