import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from "vitest";
import type { GuestGuide, PlanSummary } from "@guidesk/contracts";
import { insertBusiness } from "./benefits-helpers.js";
import {
  afterStepUp,
  aHouse,
  chooseCard,
  comeBack,
  pathOf,
  resetStarts,
  saveCard,
  startSave,
} from "./billing-helpers.js";
import {
  addStay,
  copyStayLink,
  enableRequestChannels,
  exchange,
  guest,
  publishedGuide,
} from "./guest-helpers.js";
import { systemQuery } from "./helpers.js";
import { captureLogs, seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * The account's card (spec 034b US1; FR-001 to FR-006, FR-024; AC-SEC-001, AC-SEC-002, AC-SEC-005):
 * only a verified return saves a card, once, for the owner who started it; the token stays encrypted
 * and never shows up in an answer or a log line. Simulated gateway, test cards.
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

/** Makes the admin the owner, and leaves it to the caller to commit. */
async function transferUnderWay(workspaceId: string): Promise<{ commit: () => Promise<void> }> {
  const client = new pg.Client({ connectionString: inject("databaseUrl") });
  await client.connect();
  await client.query("BEGIN");
  for (const [from, to] of [
    ["owner", "agent"],
    ["admin", "owner"],
  ]) {
    await client.query(`UPDATE membership SET role = $3 WHERE workspace_id = $1 AND role = $2`, [
      workspaceId,
      from,
      to,
    ]);
  }
  return {
    commit: async () => {
      await client.query("COMMIT");
      await client.end();
    },
  };
}

async function cards(workspaceId: string) {
  const { rows } = await db.query<{
    brand: string;
    last4: string;
    removed_reason: string | null;
    token_ciphertext: Buffer | null;
  }>(
    `SELECT brand, last4, removed_reason, token_ciphertext FROM plan_card
      WHERE workspace_id = $1 ORDER BY created_at`,
    [workspaceId],
  );
  return rows;
}

async function events(workspaceId: string) {
  const { rows } = await db.query<{ type: string; metadata: Record<string, unknown> }>(
    `SELECT type, metadata FROM security_event
      WHERE workspace_id = $1 AND type LIKE 'billing.%' ORDER BY occurred_at, id`,
    [workspaceId],
  );
  return rows.map((row) => [row.type, row.metadata]);
}

const plan = async (team: TeamWorkspace, member = team.owner) => {
  const response = await wsApi(ctx, member, "GET", team.workspaceId, "/plan");
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as PlanSummary;
};

const remove = (team: TeamWorkspace, member = team.owner) =>
  wsApi(ctx, member, "DELETE", team.workspaceId, "/billing/card");

describe("saving a card", () => {
  it("shows the brand and four digits, and keeps the token encrypted and out of sight", async () => {
    const team = await seedTeam(ctx, db, "card-save");
    expect((await plan(team)).billing).toMatchObject({ card: null, canManage: true, open: [] });
    const logs = captureLogs();
    const page = await startSave(ctx, team);
    const html = await ctx.fastify.inject({ method: "GET", url: page });
    expect(html.statusCode).toBe(200);
    expect(html.body).toContain("Pasarela de prueba");
    expect(html.body).not.toContain("<input");
    expect(html.headers["content-security-policy"]).toMatch(
      /^default-src 'none'; style-src 'sha.+form-action 'none'/,
    );
    // A good session with more after it is refused, so nothing of it reaches the page as HTML.
    const tail = encodeURIComponent('."><form action="https://example.com">');
    expect((await ctx.fastify.inject({ method: "GET", url: `${page}${tail}` })).statusCode).toBe(
      404,
    );
    const back = await chooseCard(ctx, page, "approved");
    const token = new URL(back, "http://x").searchParams.get("token")!;
    expect(token).toMatch(/^sim_approved_/);
    expect(await comeBack(ctx, team.owner, back)).toBe("saved");
    logs.stop();

    const summary = await plan(team);
    expect(summary.billing.card).toEqual({ brand: "Visa", last4: "4242", expiresMonth: "2030-12" });
    const [card] = await cards(team.workspaceId);
    expect(card!.token_ciphertext!.toString("latin1")).not.toContain(token);
    expect(JSON.stringify(summary)).not.toContain(token);
    logs.expectNoSecrets([token]);
    expect(await events(team.workspaceId)).toEqual([
      ["billing.card_added", { brand: "Visa", replaced: false }],
    ]);
    // An admin sees the card and no actions; an agent has no plan page.
    expect((await plan(team, team.admin)).billing).toMatchObject({
      card: { last4: "4242" },
      canManage: false,
      canRemoveCard: false,
    });
    expect((await wsApi(ctx, team.agent, "GET", team.workspaceId, "/plan")).statusCode).toBe(403);
  });

  it("saves nothing after «Cancelar», an altered answer, or a second use of the same one", async () => {
    const team = await seedTeam(ctx, db, "card-forged");
    const cancelled = await chooseCard(ctx, await startSave(ctx, team), "cancel");
    expect(await comeBack(ctx, team.owner, cancelled)).toBe("failed");

    const altered = await chooseCard(ctx, await startSave(ctx, team), "declined");
    expect(await comeBack(ctx, team.owner, altered.replace("last4=0002", "last4=4242"))).toBe(
      "failed",
    );
    // The try was used up by the altered answer: the good one comes too late.
    expect(await comeBack(ctx, team.owner, altered)).toBe("failed");

    // Another try's answer does not fit this one.
    const first = await chooseCard(ctx, await startSave(ctx, team), "approved");
    const second = await chooseCard(ctx, await startSave(ctx, team), "approved");
    const mixed = `${second.split("?")[0]}?${first.split("?")[1]}`;
    expect(await comeBack(ctx, team.owner, mixed)).toBe("failed");
    expect(await comeBack(ctx, team.owner, `${first}&token=x`)).toBe("failed");
    expect(await cards(team.workspaceId)).toEqual([]);
    expect(await events(team.workspaceId)).toEqual(
      Array.from({ length: 3 }, () => ["billing.card_save_refused", { reason: "unconfirmed" }]),
    );

    await resetStarts(db);
    const good = await chooseCard(ctx, await startSave(ctx, team), "approved");
    expect(await comeBack(ctx, team.owner, good)).toBe("saved");
    expect(await comeBack(ctx, team.owner, good)).toBe("failed");
    expect(await cards(team.workspaceId)).toHaveLength(1);
  });

  it("saves nothing for another member, a signed-out browser, an old try or an unknown one", async () => {
    const team = await seedTeam(ctx, db, "card-member");
    const other = await seedTeam(ctx, db, "card-other");
    const back = await chooseCard(ctx, await startSave(ctx, team), "approved");
    for (const member of [team.admin, team.agent, other.owner, null]) {
      expect(await comeBack(ctx, member, back)).toBe("failed");
    }
    expect(await comeBack(ctx, team.owner, `/api/v1/billing/card-return/${randomUUID()}`)).toBe(
      "failed",
    );
    expect(await comeBack(ctx, team.owner, "/api/v1/billing/card-return/nope")).toBe("failed");
    await db.query(
      `UPDATE card_save SET expires_at = now() - interval '1 minute' WHERE workspace_id = $1`,
      [team.workspaceId],
    );
    expect(await comeBack(ctx, team.owner, back)).toBe("failed");
    expect(await cards(team.workspaceId)).toEqual([]);

    // The ownership moved while the owner was on the gateway's page.
    const late = await chooseCard(ctx, await startSave(ctx, team), "approved");
    await (await transferUnderWay(team.workspaceId)).commit();
    expect(await comeBack(ctx, team.owner, late)).toBe("failed");
    expect(await cards(team.workspaceId)).toEqual([]);
  });

  it("waits for a transfer that is under way, and saves nothing for the former owner (B5)", async () => {
    const team = await seedTeam(ctx, db, "card-transfer-race");
    const back = await chooseCard(ctx, await startSave(ctx, team), "approved");
    const transfer = await transferUnderWay(team.workspaceId);
    const saving = comeBack(ctx, team.owner, back);
    await vi.waitFor(async () => {
      const { rows } = await db.query(
        `SELECT 1 FROM pg_stat_activity
          WHERE wait_event_type = 'Lock' AND query LIKE '%FROM membership%FOR SHARE%'`,
      );
      expect(rows).toHaveLength(1);
    });
    await transfer.commit();
    expect(await saving).toBe("failed");
    expect(await cards(team.workspaceId)).toEqual([]);
  });

  it("replaces the earlier card, whose token stays until the gateway deletes it", async () => {
    const team = await seedTeam(ctx, db, "card-replace");
    await saveCard(ctx, team, "approved");
    await saveCard(ctx, team, "declined");
    expect((await plan(team)).billing.card).toMatchObject({ brand: "Mastercard", last4: "0002" });
    expect(await cards(team.workspaceId)).toMatchObject([
      { last4: "4242", removed_reason: "replaced", token_ciphertext: expect.any(Buffer) },
      { last4: "0002", removed_reason: null },
    ]);
    expect((await events(team.workspaceId)).map(([type]) => type).sort()).toEqual([
      "billing.card_added",
      "billing.card_added",
      "billing.card_removed",
    ]);
  });

  it("retries an unpaid month with the new card", async () => {
    const team = await seedTeam(ctx, db, "card-retry");
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO plan_charge (workspace_id, month, currency, total_cents, status, failed_on)
       VALUES ($1, '2027-03', 'USD', 500, 'failed', '2027-04-08') RETURNING id`,
      [team.workspaceId],
    );
    await saveCard(ctx, team);
    const { rows: jobs } = await db.query<{ data: unknown }>(
      `SELECT data FROM pgboss.job WHERE name = 'billing.charge' AND data->>'chargeId' = $1`,
      [rows[0]!.id],
    );
    expect(jobs).toEqual([{ data: { chargeId: rows[0]!.id } }]);
    expect((await plan(team)).billing.open).toEqual([
      { month: "2027-03", totalCents: 500, state: "failed", reason: null, nextAttemptOn: null },
    ]);
  });
});

describe("who starts and removes a card", () => {
  it("is the owner alone, signed in again within 10 minutes", async () => {
    const team = await seedTeam(ctx, db, "card-roles");
    const other = await seedTeam(ctx, db, "card-roles-other");
    const start = (member: typeof team.owner, body: object = { locale: "es" }) =>
      wsApi(ctx, member, "POST", team.workspaceId, "/billing/card-saves", body);
    for (const member of [team.admin, team.agent]) {
      expect((await start(member)).statusCode).toBe(403);
      expect((await remove(team, member)).statusCode).toBe(403);
    }
    expect((await start(other.owner)).statusCode).toBe(404);
    expect((await remove(team, other.owner)).statusCode).toBe(404);
    expect((await start(team.owner, {})).statusCode).toBe(422);
    expect(
      (await start(team.owner, { locale: "es", returnUrl: "https://x.test" })).statusCode,
    ).toBe(422);
    await afterStepUp(async () => {
      expect((await start(team.owner)).json()).toMatchObject({ code: "step_up_required" });
      expect((await remove(team)).json()).toMatchObject({ code: "step_up_required" });
    });
    expect((await remove(team)).statusCode).toBe(404);
  });

  it("starts at most 5 a day per account (FR-024)", async () => {
    const team = await seedTeam(ctx, db, "card-limit");
    for (let n = 0; n < 5; n += 1) await startSave(ctx, team);
    const refused = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/billing/card-saves", {
      locale: "es",
    });
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toMatchObject({ code: "rate_limited" });
    expect(await events(team.workspaceId)).toEqual([
      ["billing.card_save_refused", { reason: "limit" }],
    ]);
  });

  it("leaves with the owner when the ownership moves, and both are told (B5)", async () => {
    const team = await seedTeam(ctx, db, "card-owner");
    await saveCard(ctx, team);
    const { rows: admins } = await db.query<{ id: string }>(
      `SELECT id FROM membership WHERE workspace_id = $1 AND user_id = $2`,
      [team.workspaceId, team.admin.userId],
    );
    const moved = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/ownership-transfer", {
      membershipId: admins[0]!.id,
    });
    expect(moved.statusCode, moved.body).toBe(200);
    expect(await cards(team.workspaceId)).toMatchObject([{ removed_reason: "ownership" }]);
    expect((await plan(team, team.admin)).billing).toMatchObject({ card: null, canManage: true });
    expect((await plan(team)).billing.canManage).toBe(false);
    const { rows } = await db.query<{ text: string }>(
      `SELECT data->>'text' AS text FROM pgboss.job
        WHERE data->>'template' = 'team.ownership_transferred' AND data->>'to' IN ($1, $2)`,
      [team.owner.email, team.admin.email],
    );
    expect(rows).toHaveLength(2);
    for (const { text } of rows) expect(text).toMatch(/Quitamos|We removed/);
  });

  it("removes it only with no paid house and nothing owed (B4)", async () => {
    const team = await seedTeam(ctx, db, "card-remove");
    await saveCard(ctx, team);
    const houseId = await aHouse(db, team.workspaceId, "pro");
    expect((await plan(team)).billing.canRemoveCard).toBe(false);
    const inUse = await remove(team);
    expect(inUse.statusCode).toBe(409);
    expect(inUse.json()).toMatchObject({ code: "card_in_use" });

    // With charging started, the day already used on Pro is owed until it is charged.
    await db.query(
      `UPDATE property SET status = 'removed', removed_at = now(),
      purge_after = now() + interval '30 days' WHERE id = $1`,
      [houseId],
    );
    const month = new Date(Date.now() - 6 * 3_600_000).toISOString().slice(0, 7);
    await db.query(`UPDATE network_setting SET billing_first_month = $1, billing_set_at = now()`, [
      month,
    ]);
    expect((await remove(team)).statusCode).toBe(409);
    await db.query(`UPDATE network_setting SET billing_first_month = NULL`);

    await db.query(
      `INSERT INTO plan_charge (workspace_id, month, currency, total_cents, status, failed_on)
       VALUES ($1, '2026-03', 'USD', 500, 'failed', '2026-04-08')`,
      [team.workspaceId],
    );
    expect((await remove(team)).statusCode).toBe(409);
    await db.query(
      `UPDATE plan_charge SET status = 'waived', resolved_on = '2026-04-09', waived_note = 'Prueba'
        WHERE workspace_id = $1`,
      [team.workspaceId],
    );
    expect((await plan(team)).billing.canRemoveCard).toBe(true);
    expect((await remove(team)).statusCode).toBe(204);
    expect((await plan(team)).billing.card).toBeNull();
    expect(await cards(team.workspaceId)).toMatchObject([{ removed_reason: "removed" }]);
  });
});

describe("a month left unpaid", () => {
  it("changes nothing for guests or the house: guide, stay link, Benefits, chat (SC-005)", async () => {
    const team = await seedTeam(ctx, db, "card-unpaid");
    const pin = { latitude: 12.52, longitude: -69.97 };
    await insertBusiness(db, { name: "Soda Palma Seca", country: "AW", ...pin });
    const house = await publishedGuide(ctx, team, {
      name: "Casa Divi",
      place: { country: "AW", timeZone: "America/Aruba", pin },
    });
    await db.query(`UPDATE property SET plan = 'business' WHERE id = $1`, [house.propertyId]);
    await enableRequestChannels(ctx, team);
    const stayId = await addStay(ctx, team, house.propertyId, 0);
    const link = await copyStayLink(ctx, team, house.propertyId, stayId);
    const { cookie } = await exchange(ctx, link.token);
    const query = `publicId=${house.publicId}`;

    const seen = async () => {
      const read = async (path: string, options = {}) => {
        const response = await guest(ctx, "GET", `/api/v1/guest/${path}`, options);
        expect(response.statusCode, `${path}: ${response.body}`).toBe(200);
        return response.json() as unknown;
      };
      return {
        guide: (await read(`guides/${house.publicId}`)) as GuestGuide,
        stayGuide: await read(`guides/${house.publicId}`, { cookie }),
        benefits: await read(`guides/${house.publicId}/benefits`, { cookie }),
        myBenefits: await read(`benefits/me?${query}`, { cookie }),
        // The contact the chat hands the guest over to.
        chat: await read(`chat?${query}`, { cookie }),
        houses: (await wsApi(ctx, team.owner, "GET", team.workspaceId, "/properties")).json(),
      };
    };

    const before = await seen();
    expect((before.stayGuide as GuestGuide).benefits?.code).toMatchObject({ state: "active" });
    expect(JSON.stringify(before.benefits)).toContain("Soda Palma Seca");
    expect(JSON.stringify(before.chat)).toContain("50688887777");
    await db.query(
      `INSERT INTO plan_charge (workspace_id, month, currency, total_cents, status, failed_on)
       VALUES ($1, '2026-03', 'USD', 1000, 'failed', '2026-04-08')`,
      [team.workspaceId],
    );
    expect((await plan(team)).aiReplies).toMatchObject({ limit: 50 });
    expect(await seen()).toEqual(before);

    // While a new try is on its way, «Plan» no longer gives the earlier try's reason.
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM plan_charge WHERE workspace_id = $1`,
      [team.workspaceId],
    );
    await db.query(
      `INSERT INTO plan_charge_attempt
         (charge_id, number, cause, order_number, previous_status, result, confirmed_at)
       VALUES ($1, 1, 'scheduled', $2, 'scheduled', 'declined', now())`,
      [rows[0]!.id, `unpaid-${rows[0]!.id}`],
    );
    expect((await plan(team)).billing.open).toMatchObject([{ state: "failed", reason: "card" }]);
    await db.query(`UPDATE plan_charge SET status = 'sent' WHERE id = $1`, [rows[0]!.id]);
    expect((await plan(team)).billing.open).toMatchObject([{ state: "sent", reason: null }]);

    const asked = await guest(ctx, "POST", "/api/v1/guest/chat/messages", {
      payload: { publicId: house.publicId, text: "Hola", language: "es", clientId: randomUUID() },
      cookie: cookie!,
    });
    expect(asked.statusCode, asked.body).toBe(202);
  });
});

describe("the simulated gateway's page", () => {
  it("answers 404 to a forged session, and needs no sign-in for a good one", async () => {
    const forged = await ctx.fastify.inject({
      method: "GET",
      url: "/api/v1/simulated-provider/card?session=e30.x",
    });
    expect(forged.statusCode).toBe(404);
    expect(
      (await ctx.fastify.inject({ method: "GET", url: "/api/v1/simulated-provider/card" }))
        .statusCode,
    ).toBe(404);
    const team = await seedTeam(ctx, db, "card-page");
    const page = await startSave(ctx, team, "en");
    const html = await ctx.fastify.inject({ method: "GET", url: page });
    expect(html.body).toContain('<html lang="en">');
    expect(pathOf(`http://localhost:3000${page}`)).toBe(page);
  });
});
