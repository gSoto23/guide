import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { PlanSummary } from "@guidesk/contracts";
import { costaRicaDate } from "@guidesk/domain";
import { systemQuery } from "./helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * GET plan (spec 034a US1, FR-010 to FR-013; feature 011 US4, T016): owners and admins read each
 * house's plan and price, the total, the Free houses, the reply cap with its source and usage, the
 * renewal moment (the Costa Rica month, spec 035) and the contact; agents are refused and logged;
 * the query is strict; there is no way to write a plan through the API. Synthetic data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"), { PLAN_CONTACT_EMAIL: "planes@example.com" });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "plans");
});

afterAll(async () => {
  delete process.env.PLAN_CONTACT_EMAIL;
  await db.close();
  await ctx.app.close();
});

async function insertProperty(
  workspaceId: string,
  plan: "free" | "pro" | "business" = "free",
  name = `Casa ${randomUUID().slice(0, 8)}`,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, plan)
     VALUES ($1, $2, '{es}', 'needs_details', 'manual', $3) RETURNING id`,
    [workspaceId, name, plan],
  );
  return rows[0]!.id;
}

async function usedThisMonth(workspaceId: string, propertyId: string, replies: number) {
  await db.query(
    `INSERT INTO chat_usage_daily (workspace_id, property_id, day, replies)
     VALUES ($1, $2, date_trunc('month', now() AT TIME ZONE 'America/Costa_Rica')::date, $3)
     ON CONFLICT (property_id, day) DO UPDATE SET replies = $3`,
    [workspaceId, propertyId, replies],
  );
}

const read = async (member = team.owner) => {
  const response = await wsApi(ctx, member, "GET", team.workspaceId, "/plan");
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as PlanSummary;
};

describe("GET plan (spec 034a FR-010 to FR-013; feature 011 FR-014)", () => {
  it("shows a Free account's house, its 50 replies, usage, renewal, and contact", async () => {
    const propertyId = await insertProperty(team.workspaceId, "free", "Casa Almendro");
    await usedThisMonth(team.workspaceId, propertyId, 35);
    // Usage of last month does not count.
    await db.query(
      `INSERT INTO chat_usage_daily (workspace_id, property_id, day, replies)
       VALUES ($1, $2,
         (date_trunc('month', now() AT TIME ZONE 'America/Costa_Rica') - interval '1 day')::date, 40)`,
      [team.workspaceId, propertyId],
    );
    const summary = await read();
    expect(summary).toMatchObject({
      workspaceId: team.workspaceId,
      changedAt: null,
      contactEmail: "planes@example.com",
      properties: [
        { id: propertyId, name: "Casa Almendro", plan: "free", priceCents: 0, cover: null },
      ],
      mix: { free: 1, pro: 0, business: 0 },
      prices: { proCents: 500, businessCents: 1000, volume: false },
      totalCents: 0,
      free: { used: 1, limit: 2 },
      extraPropertyPlan: null,
      aiReplies: { limit: 50, used: 35, source: "plan" },
      topUps: { balance: 0, items: [] },
      // Spec 039: what each plan gives, and the packs the simulated gateway sells.
      planReplies: { freeBase: 50, pro: 100, business: 200 },
      packs: { replies: 100, priceCents: 1000, maxPerPurchase: 10, available: true },
    });
    // Spec 034b FR-003: the owner manages the card and the plans; an admin only reads them.
    expect(summary.billing).toEqual({
      firstMonth: null,
      card: null,
      canManage: true,
      canRemoveCard: false,
      estimate: { month: costaRicaDate(new Date()).slice(0, 7), totalCents: 0 },
      open: [],
    });
    const admin = await read(team.admin);
    expect(admin.mix.free).toBe(1);
    expect(admin.billing).toEqual({ ...summary.billing, canManage: false });
  });

  it("starts and renews the month on the 1st at 00:00 in Costa Rica (spec 035 FR-037)", async () => {
    // The service reads the real clock: the month is today's in Costa Rica (UTC−6, no DST), so
    // in December 2026 it is 2026-12-01T06:00Z to 2027-01-01T06:00Z.
    const [year, month] = costaRicaDate(new Date()).split("-").map(Number) as [number, number];
    const first = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}-01T06:00:00.000Z`;
    const { aiReplies } = await read();
    expect(aiReplies.monthStart).toBe(first(year, month));
    expect(aiReplies.resetsAt).toBe(month === 12 ? first(year + 1, 1) : first(year, month + 1));
    expect(new Date(aiReplies.resetsAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("adds 100 replies per Pro and 200 per Business house, at list or volume prices", async () => {
    const pro = await insertProperty(team.workspaceId, "pro");
    await insertProperty(team.workspaceId, "pro");
    await insertProperty(team.workspaceId, "business");
    // A removed house never counts.
    const removed = await insertProperty(team.workspaceId, "business");
    await db.query(
      `UPDATE property SET status = 'removed', removed_at = now(),
         purge_after = now() + interval '30 days' WHERE id = $1`,
      [removed],
    );
    await db.query(
      `UPDATE workspace SET extra_property_plan = 'pro', plan_changed_at = now() WHERE id = $1`,
      [team.workspaceId],
    );
    const mixed = await read();
    // The business model's example: 2 Pro, 1 Business and 1 Free give 450 replies and USD 20.
    expect(mixed).toMatchObject({
      mix: { free: 1, pro: 2, business: 1 },
      totalCents: 2000,
      extraPropertyPlan: "pro",
      aiReplies: { limit: 450, source: "plan" },
    });
    expect(mixed.changedAt).not.toBeNull();
    expect(mixed.properties.find((house) => house.id === pro)).toMatchObject({ priceCents: 500 });
    expect(mixed.properties.map((house) => house.id)).not.toContain(removed);

    await db.query(
      `UPDATE workspace SET pro_price_cents = 400, ai_reply_monthly_limit = 2000 WHERE id = $1`,
      [team.workspaceId],
    );
    const volume = await read();
    expect(volume).toMatchObject({
      prices: { proCents: 400, businessCents: 1000, volume: true },
      totalCents: 1800,
      aiReplies: { limit: 2000, source: "custom" },
    });
    expect(volume.properties.find((house) => house.id === pro)).toMatchObject({ priceCents: 400 });
    await db.query(
      `UPDATE workspace SET pro_price_cents = NULL, ai_reply_monthly_limit = NULL WHERE id = $1`,
      [team.workspaceId],
    );

    // With no Free house left the account loses the Free 50: 3 Pro and 1 Business give 500.
    await db.query(
      `UPDATE property SET plan = 'pro' WHERE workspace_id = $1 AND plan = 'free'
         AND status = 'active'`,
      [team.workspaceId],
    );
    expect(await read()).toMatchObject({
      mix: { free: 0, pro: 3, business: 1 },
      totalCents: 2500,
      aiReplies: { limit: 500, source: "plan" },
    });
    await db.query(
      `UPDATE property SET plan = 'free' WHERE workspace_id = $1 AND status = 'active'
         AND id <> ALL($2::uuid[])`,
      [
        team.workspaceId,
        mixed.properties.filter((house) => house.plan !== "free").map((house) => house.id),
      ],
    );
    await db.query(`UPDATE workspace SET extra_property_plan = NULL WHERE id = $1`, [
      team.workspaceId,
    ]);
  });

  it("refuses agents with a logged denial, and any query parameter", async () => {
    const refused = await wsApi(ctx, team.agent, "GET", team.workspaceId, "/plan");
    expect(refused.statusCode).toBe(403);
    const { rows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM security_event
        WHERE type = 'access.role_denied' AND workspace_id = $1 AND actor_user_id = $2`,
      [team.workspaceId, team.agent.userId],
    );
    expect(rows[0]!.n).toBeGreaterThan(0);
    const extra = await wsApi(ctx, team.owner, "GET", team.workspaceId, "/plan?plan=business");
    expect(extra.statusCode).toBe(422);
  });

  it("has no way to change a plan through the API (AC-SEC-002)", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"] as const) {
      const response = await wsApi(ctx, team.owner, method, team.workspaceId, "/plan", {
        extraPropertyPlan: "business",
        proPriceCents: 0,
      });
      expect(response.statusCode, method).toBeGreaterThanOrEqual(400);
    }
    const renamed = await wsApi(ctx, team.owner, "PATCH", team.workspaceId, "", {
      name: "Hospedajes Plan",
      extraPropertyPlan: "business",
    });
    expect(renamed.statusCode).toBeGreaterThanOrEqual(400);
    const house = await insertProperty(team.workspaceId);
    const edited = await wsApi(ctx, team.owner, "PATCH", team.workspaceId, `/properties/${house}`, {
      plan: "business",
    });
    expect(edited.statusCode).toBeGreaterThanOrEqual(400);
    const { rows } = await db.query<{ extra: string | null; plan: string }>(
      `SELECT w.extra_property_plan AS extra, p.plan FROM workspace w
         JOIN property p ON p.workspace_id = w.id WHERE w.id = $1 AND p.id = $2`,
      [team.workspaceId, house],
    );
    expect(rows[0]).toEqual({ extra: null, plan: "free" });
  });

  it("gives each house its cover photo, signed, when it has a ready one (spec 039)", async () => {
    const other = await seedTeam(ctx, db, "plans-covers");
    const withCover = await insertProperty(other.workspaceId, "pro", "Casa Con Foto");
    const without = await insertProperty(other.workspaceId, "business", "Casa Sin Foto");
    const mediaId = randomUUID();
    const prefix = `media/${other.workspaceId}/${mediaId}/`;
    await db.query(
      `INSERT INTO media_object (id, workspace_id, kind, status, object_prefix, variants, bytes, width, height)
       VALUES ($1, $2, 'image', 'ready', $3, $4, 1000, 1600, 900)`,
      [
        mediaId,
        other.workspaceId,
        prefix,
        JSON.stringify({
          large: { key: `${prefix}large.webp`, bytes: 800, width: 1600, height: 900 },
          small: { key: `${prefix}small.webp`, bytes: 200, width: 640, height: 360 },
        }),
      ],
    );
    await db.query(`UPDATE property SET cover_media_id = $1 WHERE id = $2`, [mediaId, withCover]);
    const response = await wsApi(ctx, other.admin, "GET", other.workspaceId, "/plan");
    expect(response.statusCode, response.body).toBe(200);
    const [first, second] = (response.json() as PlanSummary).properties;
    expect(first).toMatchObject({ id: withCover, plan: "pro", priceCents: 500 });
    expect(first!.cover!.url).toContain("large.webp");
    expect(first!.cover!.smallUrl).toContain("small.webp");
    expect(second).toMatchObject({ id: without, plan: "business", cover: null });
  });

  it("shows open top-ups oldest first, their balance, and no notes (feature 019 US4)", async () => {
    const { rows: added } = await db.query<{ id: string }>(
      `INSERT INTO ai_top_up (workspace_id, replies_granted, replies_used, note, created_at)
       VALUES ($1, 250, 12, 'Nota privada del fundador', now() - interval '2 days'),
              ($1, 100, 0, 'Otra nota', now() - interval '1 day'),
              ($1, 50, 50, 'Agotada', now()),
              ($1, 70, 0, 'Vencida', now() - interval '13 months')
       RETURNING id`,
      [team.workspaceId],
    );
    await db.query(`UPDATE ai_top_up SET expires_at = now() - interval '1 month' WHERE id = $1`, [
      added[3]!.id,
    ]);
    const summary = await read();
    expect(summary.topUps.balance).toBe(338);
    expect(summary.topUps.items.map((item) => [item.id, item.granted, item.remaining])).toEqual([
      [added[0]!.id, 250, 238],
      [added[1]!.id, 100, 100],
    ]);
    expect(JSON.stringify(summary)).not.toContain("nota");
    // Members of another workspace see nothing of these.
    const other = await seedTeam(ctx, db, "plans-other");
    const response = await wsApi(ctx, other.owner, "GET", other.workspaceId, "/plan");
    expect((response.json() as PlanSummary).topUps).toEqual({ balance: 0, items: [] });
    await db.query(`DELETE FROM ai_top_up WHERE workspace_id = $1`, [team.workspaceId]);
  });
});
