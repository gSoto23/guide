import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  HostEarnings,
  MemberServiceRequest,
  PropertyMonth,
  RequestsMonthSummary,
  ServiceRequestPage,
} from "@guidesk/contracts";
import { costaRicaDate, dayWindow } from "@guidesk/domain";
import { insertBusiness } from "./benefits-helpers.js";
import { systemQuery } from "./helpers.js";
import { insertPurchase } from "./money-helpers.js";
import {
  insertProperty,
  insertStay,
  seedTeam,
  wsApi,
  type TeamWorkspace,
} from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * «Este mes en {casa}» (spec 032a FR-019, T018) and «Este mes» in Extras (FR-032, T029): this
 * month's guide opens, answered questions and purchases for one house, the share generated for
 * owners and admins only, and the month's requests with approved amounts per currency. The
 * houses are in Guyana, a country no other test file uses for businesses. Fictional data.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house = "";
let quiet = "";

const GEORGETOWN = { latitude: 6.8013, longitude: -58.1551 };
const TIME_ZONE = "America/Guyana";
/** Two days before this month began, in any time zone. */
const lastMonth = (() => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 2 * 86_400_000);
})();

const month = (propertyId: string, member = team.owner) =>
  wsApi(ctx, member, "GET", team.workspaceId, `/properties/${propertyId}/month`);
const summary = (query = "", member = team.owner) =>
  wsApi(ctx, member, "GET", team.workspaceId, `/service-requests/summary${query}`);

async function aGyHouse(name: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, $2, ARRAY['es'], 'ready', 'manual', 'GY', $3, $4, $5, $6) RETURNING id`,
    [
      team.workspaceId,
      name,
      TIME_ZONE,
      GEORGETOWN.latitude,
      GEORGETOWN.longitude,
      team.owner.userId,
    ],
  );
  return rows[0]!.id;
}

/** A calendar day `days` from today in Costa Rica. */
const day = (days: number) => costaRicaDate(new Date(Date.now() + days * 86_400_000));

async function aRequest(
  propertyId: string,
  status: string,
  price: number,
  currency: string,
  times: {
    createdAt?: string;
    answeredAt?: string;
    /** Spec 039: the requested day and time, the stay's days and the extra's photo. */
    requestedDate?: string;
    requestedTime?: string;
    stay?: { checkInDate: string; checkoutDate: string };
    mediaId?: string;
  } = {},
): Promise<string> {
  const stayId = await insertStay(db, team.workspaceId, propertyId, {
    checkInDate: times.stay?.checkInDate ?? day(0),
    checkoutDate: times.stay?.checkoutDate ?? day(1),
    channel: "Direct",
  });
  const { rows: extra } = await db.query<{ id: string }>(
    `INSERT INTO extra (workspace_id, property_id, source_language, name, price, currency, media_id)
     VALUES ($1, $2, 'es', '{"es": "Paseo"}', $3, $4, $5) RETURNING id`,
    [team.workspaceId, propertyId, price, currency, times.mediaId ?? null],
  );
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO service_request (workspace_id, property_id, stay_id, extra_id, extra_name,
       source_language, price, currency, quantity, status, expires_at, created_at, answered_at,
       requested_date, requested_time)
     VALUES ($1, $2, $3, $4, '{"es": "Paseo"}', 'es', $5, $6, 2, $7, now() + interval '1 day',
       coalesce($8::timestamptz, now()), $9::timestamptz, $10::date, $11::time)
     RETURNING id`,
    [
      team.workspaceId,
      propertyId,
      stayId,
      extra[0]!.id,
      price,
      currency,
      status,
      times.createdAt ?? null,
      times.answeredAt ?? null,
      times.requestedDate ?? null,
      times.requestedTime ?? null,
    ],
  );
  return rows[0]!.id;
}

/** A ready photo of the workspace, as the media pipeline leaves it. */
async function aPhoto(): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `WITH prefix AS (SELECT 'media/' || $1::text || '/' || gen_random_uuid() || '/' AS p)
     INSERT INTO media_object (workspace_id, kind, status, object_prefix, variants)
     SELECT $1::uuid, 'image', 'ready', p,
            jsonb_build_object('large', jsonb_build_object('key', p || 'large.webp'),
                               'small', jsonb_build_object('key', p || 'small.webp'))
       FROM prefix
     RETURNING id`,
    [team.workspaceId],
  );
  return rows[0]!.id;
}

const listOf = async (query: string, member = team.owner) => {
  const response = await wsApi(
    ctx,
    member,
    "GET",
    team.workspaceId,
    `/service-requests?${query}&lang=es`,
  );
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as ServiceRequestPage;
};

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "mes-casa");
  await db.query(`UPDATE workspace SET extra_property_plan = 'business' WHERE id = $1`, [
    team.workspaceId,
  ]);
  house = await aGyHouse("Casa Demerara");
  quiet = await aGyHouse("Casa Tranquila");
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("the month in one house (FR-019)", () => {
  it("starts at zero, and hides the share from an invitado", async () => {
    const owner = await month(quiet);
    expect(owner.statusCode, owner.body).toBe(200);
    expect(owner.headers["cache-control"]).toBe("no-store");
    expect(owner.json()).toEqual<PropertyMonth>({
      month: dayWindow(TIME_ZONE, new Date()).today.slice(0, 7),
      guideOpens: 0,
      answeredQuestions: 0,
      purchases: 0,
      generatedCrc: 0,
    });
    const agent = (await month(quiet, team.agent)).json() as PropertyMonth;
    expect(agent).not.toHaveProperty("generatedCrc");
  });

  it("counts opens, answered questions and purchases of this house only", async () => {
    const today = dayWindow(TIME_ZONE, new Date()).today;
    await db.query(
      `INSERT INTO guide_open_daily (workspace_id, property_id, day, link_kind, opens)
       VALUES ($1, $2, $3, 'property', 3), ($1, $2, $3, 'stay', 1), ($1, $4, $3, 'stay', 9)`,
      [team.workspaceId, house, today, quiet],
    );
    const { rows: chat } = await db.query<{ id: string }>(
      `INSERT INTO conversation (workspace_id, property_id, cookie_hash, language, status)
       VALUES ($1, $2, md5(random()::text) || md5(random()::text), 'es', 'open') RETURNING id`,
      [team.workspaceId, house],
    );
    await db.query(
      `INSERT INTO agent_trace (workspace_id, conversation_id, decision)
       VALUES ($1, $2, 'answered'), ($1, $2, 'answered'), ($1, $2, 'held'),
              ($1, $2, 'answered')`,
      [team.workspaceId, chat[0]!.id],
    );
    await db.query(
      `UPDATE agent_trace SET created_at = date_trunc('month', now()) - interval '2 days'
        WHERE id = (SELECT id FROM agent_trace WHERE conversation_id = $1 AND decision = 'answered'
                     ORDER BY id LIMIT 1)`,
      [chat[0]!.id],
    );
    const shop = await insertBusiness(db, {
      name: "Pepperpot Demerara",
      country: "GY",
      ...GEORGETOWN,
    });
    const place = { workspaceId: team.workspaceId, timeZone: TIME_ZONE, ...GEORGETOWN };
    await insertPurchase(db, { ...place, propertyId: house }, shop);
    await insertPurchase(db, { ...place, propertyId: house }, shop);
    await insertPurchase(db, { ...place, propertyId: quiet }, shop, {
      madeAt: lastMonth,
    });

    const read = (await month(house)).json() as PropertyMonth;
    expect(read).toMatchObject({ guideOpens: 4, purchases: 2 });
    expect(read.answeredQuestions).toBe(2);
    expect(read.generatedCrc).toBeGreaterThan(0);
    const quietMonth = (await month(quiet)).json() as PropertyMonth;
    expect(quietMonth).toMatchObject({ guideOpens: 9, purchases: 0, answeredQuestions: 0 });
  });

  it("agrees with Ganancias on the share generated this month", async () => {
    const earnings = (
      await wsApi(ctx, team.owner, "GET", team.workspaceId, "/earnings")
    ).json() as HostEarnings;
    const houseShare = ((await month(house)).json() as PropertyMonth).generatedCrc!;
    const quietShare = ((await month(quiet)).json() as PropertyMonth).generatedCrc!;
    expect(houseShare + quietShare).toBe(earnings.tiles.generatedCrc);
  });

  it("answers 404 for a removed house, another workspace's house and a bad id", async () => {
    const removed = await insertProperty(db, team.workspaceId, { status: "removed" });
    expect((await month(removed)).statusCode).toBe(404);
    const other = await seedTeam(ctx, db, "mes-casa-otro");
    const foreign = await wsApi(
      ctx,
      other.owner,
      "GET",
      other.workspaceId,
      `/properties/${house}/month`,
    );
    expect(foreign.statusCode).toBe(404);
    expect((await month("no-es-un-id")).statusCode).toBe(404);
  });
});

describe("the month's requests in Extras (FR-032)", () => {
  it("counts requests, approvals and rejections, with approved amounts per currency", async () => {
    await aRequest(house, "confirmed", 30, "USD");
    await aRequest(house, "confirmed", 12.5, "USD");
    await aRequest(quiet, "confirmed", 15_000, "CRC");
    await aRequest(house, "declined", 40, "USD");
    await aRequest(quiet, "waiting", 40, "USD");
    const response = await summary("", team.agent);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual<RequestsMonthSummary>({
      month: costaRicaDate(new Date()).slice(0, 7),
      total: 5,
      approved: 3,
      rejected: 1,
      approvedAmounts: [
        { currency: "CRC", amount: 30_000 },
        { currency: "USD", amount: 85 },
      ],
    });
  });

  it("reads another month empty and refuses a malformed month", async () => {
    expect((await summary("?month=2020-01")).json()).toEqual<RequestsMonthSummary>({
      month: "2020-01",
      total: 0,
      approved: 0,
      rejected: 0,
      approvedAmounts: [],
    });
    expect((await summary("?month=2020-13")).statusCode).toBe(422);
  });
});

describe("Pedidos lists (FR-029, FR-030)", () => {
  it("lists waiting requests oldest first and decided ones by when the guest asked", async () => {
    const hours = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString();
    const newer = await aRequest(quiet, "waiting", 5, "USD", { createdAt: hours(1) });
    const older = await aRequest(quiet, "waiting", 5, "USD", { createdAt: hours(30) });
    const early = await aRequest(quiet, "declined", 5, "USD", {
      createdAt: hours(50),
      answeredAt: hours(2),
    });
    const late = await aRequest(quiet, "confirmed", 5, "USD", {
      createdAt: hours(40),
      answeredAt: hours(1),
    });
    const list = async (status: string) =>
      (await listOf(`status=${status}&propertyId=${quiet}`)).items.map((item) => item.id);
    const waiting = await list("waiting");
    expect(waiting.indexOf(older)).toBeLessThan(waiting.indexOf(newer));
    expect(waiting).not.toContain(late);
    const decided = await list("decided");
    expect(decided.indexOf(late)).toBeLessThan(decided.indexOf(early));
    expect(decided).not.toContain(older);
    // Spec 039: «Historial» groups by the month the guest asked, so an old request answered last
    // stays below a newer one answered first.
    const askedFirst = await aRequest(quiet, "declined", 5, "USD", {
      createdAt: hours(60),
      answeredAt: hours(0.5),
    });
    const askedLater = await aRequest(quiet, "expired", 5, "USD", { createdAt: hours(45) });
    const history = await list("decided");
    expect(history.indexOf(askedLater)).toBeLessThan(history.indexOf(askedFirst));
    expect(history.indexOf(late)).toBeLessThan(history.indexOf(askedLater));
    const refused = await wsApi(
      ctx,
      team.owner,
      "GET",
      team.workspaceId,
      "/service-requests?status=closed",
    );
    expect(refused.statusCode).toBe(422);
  });
});

describe("Extras by house and still to do (spec 039)", () => {
  it("lists the approved requests still to do, the soonest first, for an invitado too", async () => {
    const house3 = await aGyHouse("Casa Esequibo");
    const soon = await aRequest(house3, "confirmed", 55, "USD", {
      requestedDate: day(1),
      requestedTime: "07:00",
      stay: { checkInDate: day(0), checkoutDate: day(4) },
    });
    const later = await aRequest(house3, "confirmed", 30, "USD", {
      requestedDate: day(3),
      stay: { checkInDate: day(0), checkoutDate: day(4) },
    });
    // No day of its own: it counts while the stay lasts.
    const noDay = await aRequest(house3, "confirmed", 10, "USD", {
      stay: { checkInDate: day(-1), checkoutDate: day(2) },
    });
    const done = await aRequest(house3, "confirmed", 85, "USD", {
      requestedDate: day(-2),
      stay: { checkInDate: day(-4), checkoutDate: day(-1) },
    });
    const ended = await aRequest(house3, "confirmed", 10, "USD", {
      stay: { checkInDate: day(-5), checkoutDate: day(-2) },
    });
    const waiting = await aRequest(house3, "waiting", 20, "USD", { requestedDate: day(2) });
    const declined = await aRequest(house3, "declined", 20, "USD", { requestedDate: day(2) });

    const page = await listOf(`status=upcoming&propertyId=${house3}`, team.agent);
    expect(page.items.map((item) => item.id)).toEqual([noDay, soon, later]);
    for (const left of [done, ended, waiting, declined]) {
      expect(page.items.map((item) => item.id)).not.toContain(left);
    }
    expect(page.items[1]).toMatchObject({ status: "confirmed", requestedTime: "07:00" });
    // Other houses' requests stay out with the filter, and come in without it.
    const all = await listOf("status=upcoming");
    expect(all.items.every((item) => item.status === "confirmed")).toBe(true);
    expect(all.items.map((item) => item.id)).toEqual(expect.arrayContaining([noDay, soon, later]));
  });

  it("gives each request its extra's current photo, or none", async () => {
    const house4 = await aGyHouse("Casa Berbice");
    const photo = await aPhoto();
    const withPhoto = await aRequest(house4, "waiting", 85, "USD", { mediaId: photo });
    const without = await aRequest(house4, "waiting", 30, "USD");
    const removed = await aRequest(house4, "waiting", 30, "USD");
    await db.query(
      `DELETE FROM extra WHERE id = (SELECT extra_id FROM service_request WHERE id = $1)`,
      [removed],
    );
    const page = await listOf(`status=waiting&propertyId=${house4}`);
    const byId = new Map(page.items.map((item) => [item.id, item]));
    expect(byId.get(withPhoto)!.image?.url).toMatch(/large\.webp/);
    expect(byId.get(withPhoto)!.image?.smallUrl).toMatch(/small\.webp/);
    expect(byId.get(without)!.image).toBeNull();
    expect(byId.get(removed)!.image).toBeNull();
    // The answer comes back with it too.
    const confirmed = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/service-requests/${withPhoto}/confirm`,
    );
    expect(confirmed.statusCode, confirmed.body).toBe(200);
    expect((confirmed.json() as MemberServiceRequest).image?.url).toMatch(/large\.webp/);
  });

  it("counts one house's month, and nothing for another workspace's house", async () => {
    const house5 = await aGyHouse("Casa Rupununi");
    await aRequest(house5, "confirmed", 40, "USD");
    await aRequest(house5, "declined", 25, "USD");
    await aRequest(house5, "waiting", 25, "USD");
    expect(
      (await summary(`?propertyId=${house5}`, team.agent)).json(),
    ).toEqual<RequestsMonthSummary>({
      month: costaRicaDate(new Date()).slice(0, 7),
      total: 3,
      approved: 1,
      rejected: 1,
      approvedAmounts: [{ currency: "USD", amount: 80 }],
    });
    const other = await seedTeam(ctx, db, "mes-casa-ajena");
    const foreign = await wsApi(
      ctx,
      other.owner,
      "GET",
      other.workspaceId,
      `/service-requests/summary?propertyId=${house5}`,
    );
    expect(foreign.statusCode, foreign.body).toBe(200);
    expect((foreign.json() as RequestsMonthSummary).total).toBe(0);
    expect((await summary("?propertyId=no-es-un-id")).statusCode).toBe(422);
  });
});
