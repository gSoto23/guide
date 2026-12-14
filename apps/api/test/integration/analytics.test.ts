import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { AnalyticsSummary } from "@guidesk/contracts";
import { addDays, guestPaysCrc } from "@guidesk/domain";
import { insertBusiness } from "./benefits-helpers.js";
import { systemQuery } from "./helpers.js";
import { crDate } from "./guest-helpers.js";
import { insertPurchase, type PurchasePlace } from "./money-helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * H13 Analítica (spec 032c T002, contracts/host-api.md): the guide's value, opens per day, topics
 * and extras requests for a house and the workspace, by the house's local day; and the network's
 * purchases, sales, savings, earnings (owners and admins only) and top businesses, by Costa Rica
 * day. Fictional houses and businesses; the network ones in Argentina, where no other test file
 * puts any. Synthetic data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let net: TeamWorkspace;
let casa = "";
let utcHouse = "";
let removedQuiet = "";
let place: PurchasePlace;
let secondPlace: PurchasePlace;
let soda = "";
let cafe = "";
const conversations = new Map<string, string>();

const SALTA = { latitude: -24.789, longitude: -65.41 };
const AR_ZONE = "America/Argentina/Salta";

/** Noon in Costa Rica `days` days ago (UTC−6). */
const noonAgo = (days: number) => `${crDate(-days)}T18:00:00Z`;

/** Houses are inserted directly: the API asks larger workspaces for a second factor. */
async function createProperty(name: string, workspace = team): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, created_by)
     VALUES ($1, $2, ARRAY['es', 'en'], 'ready', 'manual', 'CR', 'America/Costa_Rica', $3)
     RETURNING id`,
    [workspace.workspaceId, name, workspace.owner.userId],
  );
  return rows[0]!.id;
}

async function networkHouse(name: string): Promise<PurchasePlace> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, $2, ARRAY['es'], 'ready', 'manual', 'AR', $3, $4, $5, $6) RETURNING id`,
    [net.workspaceId, name, AR_ZONE, SALTA.latitude, SALTA.longitude, net.owner.userId],
  );
  return { workspaceId: net.workspaceId, propertyId: rows[0]!.id, timeZone: AR_ZONE, ...SALTA };
}

async function conversationOf(propertyId: string): Promise<string> {
  const known = conversations.get(propertyId);
  if (known) return known;
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO conversation (workspace_id, property_id, cookie_hash, language)
     VALUES ($1, $2, md5(random()::text) || md5(random()::text), 'es') RETURNING id`,
    [team.workspaceId, propertyId],
  );
  conversations.set(propertyId, rows[0]!.id);
  return rows[0]!.id;
}

let seq = 0;
async function question(
  propertyId: string,
  at: string,
  decision: string,
  options: { reason?: string; topic?: string | null; text?: string } = {},
): Promise<void> {
  const conversationId = await conversationOf(propertyId);
  seq += 1;
  const { rows: message } = await db.query<{ id: string }>(
    `INSERT INTO chat_message (workspace_id, conversation_id, seq, author, body, created_at)
     VALUES ($1, $2, $3, 'guest', $4, $5) RETURNING id`,
    [team.workspaceId, conversationId, seq, options.text ?? "¿Una pregunta?", at],
  );
  const classification =
    options.topic === null ? null : JSON.stringify({ topic: options.topic ?? "other" });
  await db.query(
    `INSERT INTO agent_trace (workspace_id, conversation_id, guest_message_id, classification,
       decision, reason, created_at)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)`,
    [
      team.workspaceId,
      conversationId,
      message[0]!.id,
      classification,
      decision,
      options.reason ?? null,
      at,
    ],
  );
}

/** A stay that checked in `checkedInAgo` days ago, opened at `openedAt` (or never). */
async function stay(
  propertyId: string,
  checkedInAgo: number,
  openedAt: string | null,
  options: { withRequest?: boolean; status?: "active" | "cancelled" } = {},
): Promise<void> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO stay (workspace_id, property_id, source, check_in_date, checkout_date, channel,
       guide_opened_at, status)
     VALUES ($1, $2, 'manual', $3, $4, 'Directo', $5, $6) RETURNING id`,
    [
      team.workspaceId,
      propertyId,
      crDate(-checkedInAgo),
      crDate(-checkedInAgo + 4),
      openedAt,
      options.status ?? "active",
    ],
  );
  if (!options.withRequest) return;
  const { rows: extra } = await db.query<{ id: string }>(
    `INSERT INTO extra (workspace_id, property_id, source_language, name, price, currency)
     VALUES ($1, $2, 'es', '{"es": "Recogida"}', 85, 'USD') RETURNING id`,
    [team.workspaceId, propertyId],
  );
  await db.query(
    `INSERT INTO service_request (workspace_id, property_id, stay_id, extra_id, extra_name,
       source_language, price, currency, status, expires_at)
     VALUES ($1, $2, $3, $4, '{"es": "Recogida"}', 'es', 85, 'USD', 'waiting', now() + interval '1 day')`,
    [team.workspaceId, propertyId, rows[0]!.id, extra[0]!.id],
  );
}

const daily = (table: string, columns: string, values: unknown[]) =>
  db.query(
    `INSERT INTO ${table} (workspace_id, property_id, ${columns}) VALUES (${values
      .map((_, i) => `$${i + 1}`)
      .join(", ")})`,
    values,
  );

/** Noon in Costa Rica, `days` ago, as a date. */
const crNoon = (days: number) => new Date(noonAgo(days));

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "analytics");
  casa = await createProperty("Casa Colibrí");
  utcHouse = await createProperty("Casa sin zona");
  const removedBusy = await createProperty("Casa retirada");
  removedQuiet = await createProperty("Casa vacía");
  await db.query(`UPDATE property SET time_zone = NULL WHERE id = $1`, [utcHouse]);
  await db.query(
    `UPDATE property SET status = 'removed', removed_at = now(), purge_after = now() + interval '30 days' WHERE id IN ($1, $2)`,
    [removedBusy, removedQuiet],
  );
  const ws = team.workspaceId;

  // Opens: 10 property and 5 stay opens yesterday, 4 property opens 10 days ago.
  await daily("guide_open_daily", "day, link_kind, opens", [ws, casa, crDate(-1), "property", 10]);
  await daily("guide_open_daily", "day, link_kind, opens", [ws, casa, crDate(-1), "stay", 5]);
  await daily("guide_open_daily", "day, link_kind, opens", [ws, casa, crDate(-10), "property", 4]);
  await daily("guide_open_daily", "day, link_kind, opens", [ws, utcHouse, crDate(-1), "stay", 2]);
  await daily("guide_open_daily", "day, link_kind, opens", [
    ws,
    removedBusy,
    crDate(-2),
    "property",
    1,
  ]);

  // Stays: 4 checked in 3 days ago (3 opened, 2 of them with a request), 1 checked in 20 days
  // ago and opened, and a cancelled one that never counts.
  await stay(casa, 3, noonAgo(2), { withRequest: true });
  await stay(casa, 3, noonAgo(2), { withRequest: true });
  await stay(casa, 3, noonAgo(2));
  await stay(casa, 3, null);
  await stay(casa, 20, noonAgo(19));
  await stay(casa, 3, noonAgo(2), { status: "cancelled" });

  // Questions yesterday: 4 answered (one a pointer), 3 handed off (two the chat couldn't
  // answer), and a greeting that isn't a question.
  for (let i = 0; i < 3; i += 1) await question(casa, noonAgo(1), "answered", { topic: "wifi" });
  await question(casa, noonAgo(1), "pointer", { topic: "arrival" });
  await question(casa, noonAgo(1), "held", { reason: "emergency", topic: "emergency" });
  await question(casa, noonAgo(1), "held", {
    reason: "not_confident",
    topic: null,
    text: "¿Hay una farmacia <b>cerca</b>? <script>alert(1)</script>",
  });
  await question(casa, noonAgo(1), "held", { reason: "monthly_limit" });
  await question(casa, noonAgo(1), "greeting", { topic: "greeting" });
  // Older: two answers 8 days ago, and one at 23:30 local on day −7 (already day −6 in UTC).
  await question(casa, noonAgo(8), "answered", { topic: "wifi" });
  await question(casa, noonAgo(8), "answered", { topic: "wifi" });
  await question(casa, `${crDate(-6)}T05:30:00Z`, "answered", { topic: "checkout" });
  await question(utcHouse, noonAgo(1), "answered", { topic: "wifi" });

  // Requests.
  await daily("service_request_daily", "day, status, count", [ws, casa, crDate(-1), "waiting", 2]);
  await daily("service_request_daily", "day, status, count", [
    ws,
    casa,
    crDate(-1),
    "confirmed",
    1,
  ]);
  await daily("service_request_daily", "day, status, count", [ws, casa, crDate(-10), "waiting", 1]);

  // The network, in a workspace of its own so its stays don't touch the guide numbers above.
  net = await seedTeam(ctx, db, "analytics-net");
  place = await networkHouse("Casa Salta");
  secondPlace = await networkHouse("Casa Salta Dos");
  soda = await insertBusiness(db, { name: "Soda Salta", country: "AR", ...SALTA });
  cafe = await insertBusiness(db, { name: "Café Salta", country: "AR", ...SALTA });
  await insertPurchase(db, place, soda, { totalCrc: 10_000, madeAt: crNoon(1) });
  await insertPurchase(db, place, soda, { totalCrc: 10_000, madeAt: crNoon(1) });
  await insertPurchase(db, place, soda, { totalCrc: 8_000, madeAt: crNoon(10) });
  await insertPurchase(db, secondPlace, soda, { totalCrc: 4_000, madeAt: crNoon(1) });
  const corrected = await insertPurchase(db, place, cafe, { totalCrc: 20_000, madeAt: crNoon(2) });
  await db.query(`UPDATE purchase SET total_crc = 30000, corrected_at = now() WHERE id = $1`, [
    corrected,
  ]);
  const cancelled = await insertPurchase(db, place, cafe, { totalCrc: 5_000, madeAt: crNoon(1) });
  await db.query(`UPDATE purchase SET cancelled_at = now() WHERE id = $1`, [cancelled]);
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const summaryOf = async (query: string, member = team.owner, workspace = team) => {
  const response = await wsApi(ctx, member, "GET", workspace.workspaceId, `/analytics?${query}`);
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as AnalyticsSummary;
};

describe("«Valor de la guía» (spec 032c FR-002)", () => {
  it("counts the period's stays, opens and questions for a house", async () => {
    const s = await summaryOf(`period=7&propertyId=${casa}`);
    expect(s.scope).toEqual({
      kind: "property",
      propertyId: casa,
      propertyName: "Casa Colibrí",
      removed: false,
    });
    expect(s.period).toEqual({ days: 7, timeZones: ["America/Costa_Rica"], utcFallback: false });
    expect(s.guideValue).toEqual({
      stays: 4,
      staysOpened: 3,
      stayOpens: 5,
      questions: 7,
      answered: 4,
      unanswered: 2,
    });
  });

  it("widens with the period and refuses other periods and keys", async () => {
    const month = await summaryOf(`period=30&propertyId=${casa}`);
    expect(month.guideValue).toEqual({
      stays: 5,
      staysOpened: 4,
      stayOpens: 5,
      questions: 10,
      answered: 7,
      unanswered: 2,
    });
    for (const query of ["period=14", "period=30&days=2", `propertyId=${casa}`]) {
      const refused = await wsApi(ctx, team.owner, "GET", team.workspaceId, `/analytics?${query}`);
      expect(refused.statusCode, query).toBe(422);
    }
  });

  it("counts by UTC days when a house has no time zone, and shows zeros without data", async () => {
    const s = await summaryOf(`period=7&propertyId=${utcHouse}`);
    expect(s.period).toEqual({ days: 7, timeZones: ["UTC"], utcFallback: true });
    expect(s.guideValue.answered).toBe(1);
    const quiet = await summaryOf(`period=7&propertyId=${removedQuiet}`);
    expect(quiet.scope).toMatchObject({ kind: "property", removed: true });
    expect(quiet.guideValue).toEqual({
      stays: 0,
      staysOpened: 0,
      stayOpens: 0,
      questions: 0,
      answered: 0,
      unanswered: 0,
    });
    expect(quiet.topics).toEqual([]);
    expect(quiet.opensByDay.every((day) => day.opens === 0)).toBe(true);
  });

  it("sums every house, removed ones included, for the workspace", async () => {
    const s = await summaryOf("period=7");
    expect(s.scope).toEqual({ kind: "workspace" });
    expect(s.period.utcFallback).toBe(true);
    expect(s.guideValue).toMatchObject({ stays: 4, stayOpens: 7, questions: 8, answered: 5 });
  });
});

describe("«Aperturas de la guía por día» (FR-003)", () => {
  it("lists every day of the period with its opens, zeros included", async () => {
    const week = await summaryOf(`period=7&propertyId=${casa}`);
    expect(week.opensByDay).toHaveLength(7);
    expect(week.opensByDay.at(-1)!.day).toBe(crDate(0));
    expect(week.opensByDay.find((day) => day.day === crDate(-1))!.opens).toBe(15);
    expect(week.opensByDay.reduce((total, day) => total + day.opens, 0)).toBe(15);
    const month = await summaryOf(`period=30&propertyId=${casa}`);
    expect(month.opensByDay).toHaveLength(30);
    expect(month.opensByDay.find((day) => day.day === crDate(-10))!.opens).toBe(4);
    const workspace = await summaryOf("period=7");
    expect(workspace.opensByDay.find((day) => day.day === crDate(-2))!.opens).toBe(1);
  });
});

describe("topics and extras requests (FR-007)", () => {
  it("ranks topics without greetings, and counts requests and stays with one", async () => {
    const s = await summaryOf(`period=7&propertyId=${casa}`);
    expect(s.topics).toEqual([
      { topic: "wifi", count: 3 },
      { topic: "other", count: 2 },
      { topic: "arrival", count: 1 },
      { topic: "emergency", count: 1 },
    ]);
    expect(s.requests).toEqual({
      made: 2,
      // Staging, 2026-12-14: the made requests aren't a status as well.
      byStatus: [{ status: "confirmed", count: 1 }],
      staysWithRequest: 2,
    });
    expect((await summaryOf(`period=30&propertyId=${casa}`)).requests.made).toBe(3);
  });
});

describe("«Red de comercios» (FR-004 to FR-006)", () => {
  /** What guests saved on these totals, by the domain's own rounding. */
  async function savedOn(totals: number[]): Promise<number> {
    const { rows } = await db.query<{ bp: number }>(
      `SELECT DISTINCT guest_discount_bp AS bp FROM purchase WHERE workspace_id = $1`,
      [net.workspaceId],
    );
    expect(rows).toHaveLength(1);
    return totals.reduce((sum, total) => sum + total - guestPaysCrc(total, rows[0]!.bp), 0);
  }

  /** The workspace's earnings in the last `days` Costa Rica days, counted by hand. */
  async function earnedSince(days: number, propertyId?: string): Promise<number> {
    const { rows } = await db.query<{ crc: string }>(
      `SELECT coalesce(sum(amount_crc), 0)::text AS crc FROM host_earning
        WHERE workspace_id = $1 AND ($2::uuid IS NULL OR property_id = $2)
          AND earned_at >= ($3::date::timestamp AT TIME ZONE 'America/Costa_Rica')`,
      [net.workspaceId, propertyId ?? null, addDays(crDate(0), -(days - 1))],
    );
    return Number(rows[0]!.crc);
  }

  it("counts purchases, sales, savings and earnings, without cancelled ones and with corrections", async () => {
    const s = await summaryOf("period=7", net.owner, net);
    expect(s.network).toEqual({
      purchases: 4,
      salesCrc: 10_000 + 10_000 + 4_000 + 30_000,
      savedCrc: await savedOn([10_000, 10_000, 4_000, 30_000]),
      earningsCrc: await earnedSince(7),
    });
    // The correction's extra share and the cancellation's reversal are in the period too.
    expect(s.network.earningsCrc).toBeGreaterThan(0);
    expect(s.topBusinesses).toEqual([
      { businessId: soda, name: "Soda Salta", purchases: 3 },
      { businessId: cafe, name: "Café Salta", purchases: 1 },
    ]);
    const month = await summaryOf("period=30", net.owner, net);
    expect(month.network.purchases).toBe(5);
    expect(month.topBusinesses[0]).toMatchObject({ businessId: soda, purchases: 4 });
  });

  it("narrows to a house through the stay of each benefit code", async () => {
    const s = await summaryOf(`period=7&propertyId=${secondPlace.propertyId}`, net.admin, net);
    expect(s.network).toEqual({
      purchases: 1,
      salesCrc: 4_000,
      savedCrc: await savedOn([4_000]),
      earningsCrc: await earnedSince(7, secondPlace.propertyId),
    });
    expect(s.topBusinesses).toEqual([{ businessId: soda, name: "Soda Salta", purchases: 1 }]);
  });

  it("never gives an invitado the earnings (FR-005, AC-SEC-001)", async () => {
    const s = await summaryOf("period=7", net.agent, net);
    expect(s.network.purchases).toBe(4);
    expect("earningsCrc" in s.network).toBe(false);
    const raw = await wsApi(ctx, net.agent, "GET", net.workspaceId, "/analytics?period=30");
    expect(raw.body).not.toContain("earningsCrc");
  });

  it("holds only totals, counts and business names (AC-SEC-003)", async () => {
    const s = await summaryOf("period=30", net.owner, net);
    const json = JSON.stringify(s);
    const { rows } = await db.query<{ id: string; code: string }>(
      `SELECT pu.id, bc.code FROM purchase pu JOIN benefit_code bc ON bc.id = pu.benefit_code_id
        WHERE pu.workspace_id = $1`,
      [net.workspaceId],
    );
    for (const row of rows) {
      expect(json).not.toContain(row.id);
      expect(json).not.toContain(row.code);
    }
    // The guide numbers never carry a guest's text either.
    expect(JSON.stringify(await summaryOf("period=30"))).not.toMatch(/farmacia|<script>/i);
  });

  it("shows nothing from another workspace's network", async () => {
    const s = await summaryOf("period=30");
    expect(s.network).toEqual({ purchases: 0, salesCrc: 0, savedCrc: 0, earningsCrc: 0 });
    expect(s.topBusinesses).toEqual([]);
  });
});
