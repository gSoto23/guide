import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import type { PlanSummary } from "@guidesk/contracts";
import { afterStepUp, resetStarts, saveCard } from "./billing-helpers.js";
import { systemQuery } from "./helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Reply packs (spec 039; founder 2026-12-21): the owner buys packs of 100 AI replies for USD 10,
 * simulated. Only the simulated gateway sells them; the owner alone, signed in within 10 minutes,
 * with a card on file, 1 to 10 packs at a time and 10 purchases a day. The replies come as a
 * 12-month top-up with a security event. Synthetic data and test cards only.
 */
const TILOPAY_ENV = {
  PAYMENTS_MODE: "tilopay",
  TILOPAY_API_USER: "test-user",
  TILOPAY_API_PASSWORD: "test-password",
  TILOPAY_KEY: "test-key",
};

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let real: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  // The production gateway: packs can't be sold until a real charge exists.
  real = await createTestApp(inject("databaseUrl"), TILOPAY_ENV);
  for (const name of Object.keys(TILOPAY_ENV)) delete process.env[name];
  db = systemQuery(inject("databaseUrl"));
});

beforeEach(async () => {
  await resetStarts(db);
  await db.query(`DELETE FROM rate_limit_bucket WHERE key LIKE 'reply-packs:%'`);
});

afterAll(async () => {
  await ctx.app.close();
  await real.app.close();
  await db.close();
});

const buy = (team: TeamWorkspace, body: object, member = team.owner, app = ctx) =>
  wsApi(app, member, "POST", team.workspaceId, "/billing/reply-packs", body);

async function topUps(workspaceId: string) {
  const { rows } = await db.query<{
    replies_granted: number;
    replies_used: number;
    note: string;
    months: number;
  }>(
    `SELECT replies_granted, replies_used, note,
            round(extract(epoch FROM expires_at - created_at) / 86400 / 30)::int AS months
       FROM ai_top_up WHERE workspace_id = $1 ORDER BY created_at`,
    [workspaceId],
  );
  return rows;
}

async function events(workspaceId: string) {
  const { rows } = await db.query<{
    outcome: string;
    actor_user_id: string;
    metadata: Record<string, unknown>;
  }>(
    `SELECT outcome, actor_user_id, metadata FROM security_event
      WHERE type = 'billing.reply_pack_bought' AND workspace_id = $1 ORDER BY occurred_at`,
    [workspaceId],
  );
  return rows;
}

describe("POST billing/reply-packs", () => {
  it("adds the packs as a 12-month top-up for the owner with a card, and logs it", async () => {
    const team = await seedTeam(ctx, db, "packs-buy");
    const noCard = await buy(team, { packs: 1 });
    expect(noCard.statusCode).toBe(409);
    expect(noCard.json()).toMatchObject({ code: "card_required" });
    expect(await topUps(team.workspaceId)).toEqual([]);

    await saveCard(ctx, team);
    const response = await buy(team, { packs: 2 });
    expect(response.statusCode, response.body).toBe(201);
    const summary = response.json() as PlanSummary;
    expect(summary.topUps.balance).toBe(200);
    expect(summary.topUps.items).toEqual([
      expect.objectContaining({ granted: 200, remaining: 200 }),
    ]);
    expect(summary.packs).toEqual({
      replies: 100,
      priceCents: 1000,
      maxPerPurchase: 10,
      available: true,
    });
    expect(JSON.stringify(summary)).not.toContain("Compra simulada");
    expect(await topUps(team.workspaceId)).toEqual([
      {
        replies_granted: 200,
        replies_used: 0,
        note: "Compra simulada: 2 × 100 respuestas (USD 20)",
        months: 12,
      },
    ]);
    const logged = await events(team.workspaceId);
    expect(logged).toEqual([
      {
        outcome: "success",
        actor_user_id: team.owner.userId,
        metadata: {
          packs: 2,
          replies: 200,
          amountCents: 2000,
          expiresOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
          gateway: "simulated",
        },
      },
    ]);
  });

  it("refuses everyone but the owner, other accounts, an old sign-in and a wrong count", async () => {
    const team = await seedTeam(ctx, db, "packs-roles");
    const other = await seedTeam(ctx, db, "packs-roles-other");
    await saveCard(ctx, team);
    for (const member of [team.admin, team.agent]) {
      expect((await buy(team, { packs: 1 }, member)).statusCode).toBe(403);
    }
    expect((await buy(team, { packs: 1 }, other.owner)).statusCode).toBe(404);
    for (const body of [{ packs: 0 }, { packs: 11 }, { packs: 1.5 }, { packs: "1" }, {}]) {
      expect((await buy(team, body)).statusCode, JSON.stringify(body)).toBe(422);
    }
    expect((await buy(team, { packs: 1, replies: 5000 })).statusCode).toBe(422);
    await afterStepUp(async () => {
      expect((await buy(team, { packs: 1 })).json()).toMatchObject({ code: "step_up_required" });
    });
    expect(await topUps(team.workspaceId)).toEqual([]);
    expect(await events(team.workspaceId)).toEqual([]);
  });

  it("takes 10 purchases a day per account", async () => {
    const team = await seedTeam(ctx, db, "packs-limit");
    await saveCard(ctx, team);
    for (let index = 0; index < 10; index += 1) {
      expect((await buy(team, { packs: 1 })).statusCode).toBe(201);
    }
    const refused = await buy(team, { packs: 1 });
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toMatchObject({ code: "rate_limited" });
    expect((await topUps(team.workspaceId)).length).toBe(10);
  });

  it("sells nothing on the production gateway, and says so in the summary", async () => {
    const team = await seedTeam(real, db, "packs-real");
    const plan = await wsApi(real, team.owner, "GET", team.workspaceId, "/plan");
    expect(plan.statusCode, plan.body).toBe(200);
    expect((plan.json() as PlanSummary).packs.available).toBe(false);
    const refused = await buy(team, { packs: 1 }, team.owner, real);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ code: "packs_unavailable" });
    expect(await topUps(team.workspaceId)).toEqual([]);
  });
});
