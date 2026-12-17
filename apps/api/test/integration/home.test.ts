import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { HomeSummary, HostEarnings, PropertyDetail } from "@guidesk/contracts";
import { dayWindow } from "@guidesk/domain";
import { insertBusiness } from "./benefits-helpers.js";
import { systemQuery } from "./helpers.js";
import { insertPurchase } from "./money-helpers.js";
import { queryCounter } from "./provider-helpers.js";
import {
  READY_FACTS,
  insertProperty,
  insertStay,
  seedTeam,
  wsApi,
  type TeamWorkspace,
} from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Inicio (spec 032a US1, T011; spec 038 US2, contracts/api.md §1): the tiles and their context,
 * today's and tomorrow's movements in each house's time zone, the next day with arrivals, five
 * tasks at most and what they leave out, the 14 days, the houses and the first steps, shaped by
 * role. The month's share is checked against Ganancias. Fictional houses; the purchase is in Chile, where
 * no other test file puts a business.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let casa = "";
let cerro = "";

const CR = "America/Costa_Rica";
const VALPARAISO = { latitude: -33.047, longitude: -71.612 };

const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const home = async (member = team.owner, workspaceId = team.workspaceId, query = "") => {
  const response = await wsApi(ctx, member, "GET", workspaceId, `/home${query}`);
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as HomeSummary;
};

async function aWaitingRequest(
  propertyId: string,
  options: { extra?: string; extraEn?: string; expiresInHours?: number } = {},
): Promise<void> {
  const { today } = dayWindow(CR);
  const stayId = await insertStay(db, team.workspaceId, propertyId, {
    checkInDate: addDays(today, 10),
    checkoutDate: addDays(today, 12),
  });
  const name = JSON.stringify({
    es: options.extra ?? "Desayuno",
    ...(options.extraEn ? { en: options.extraEn } : {}),
  });
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO extra (workspace_id, property_id, source_language, name, price, currency)
     VALUES ($1, $2, 'es', $3, 12, 'USD') RETURNING id`,
    [team.workspaceId, propertyId, name],
  );
  await db.query(
    `INSERT INTO service_request (workspace_id, property_id, stay_id, extra_id, extra_name,
       source_language, price, currency, status, expires_at)
     VALUES ($1, $2, $3, $4, $5, 'es', 12, 'USD', 'waiting', now() + make_interval(hours => $6))`,
    [team.workspaceId, propertyId, stayId, rows[0]!.id, name, options.expiresInHours ?? 24],
  );
}

/** A question the chat could not answer; with `text`, its message is kept. */
async function aQuestion(
  propertyId: string,
  text: string | null = null,
  workspaceId = team.workspaceId,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `WITH c AS (
       INSERT INTO conversation (workspace_id, property_id, cookie_hash, language, status,
         needs_host_reason)
       VALUES ($1, $2, md5(random()::text) || md5(random()::text), 'es', 'needs_host',
         'not_confident') RETURNING id),
     m AS (
       INSERT INTO chat_message (workspace_id, conversation_id, seq, author, body)
       SELECT $1, c.id, 1, 'guest', $3 FROM c WHERE $3::text IS NOT NULL RETURNING id)
     INSERT INTO agent_trace (workspace_id, conversation_id, guest_message_id, decision, reason)
     SELECT $1, c.id, (SELECT id FROM m), 'held', 'not_confident' FROM c RETURNING id`,
    [workspaceId, propertyId, text],
  );
  return rows[0]!.id;
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "inicio");
  await db.query(`UPDATE workspace SET extra_property_plan = 'business' WHERE id = $1`, [
    team.workspaceId,
  ]);
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("a new workspace (FR-009)", () => {
  it("shows every first step missing and nothing to do", async () => {
    const summary = await home();
    expect(summary.steps).toEqual([
      { key: "property", done: false },
      { key: "guide", done: false },
      { key: "calendar", done: false },
      { key: "share", done: false },
      { key: "payout", done: false },
    ]);
    expect(summary.tiles).toEqual({
      arrivingToday: 0,
      nextArrival: null,
      pendingRequests: 0,
      firstExpiry: null,
      pendingQuestions: 0,
      distinctQuestions: 0,
      generatedThisMonthCrc: 0,
      purchasesThisMonth: 0,
    });
    expect(summary.movements).toEqual([]);
    expect(summary.nextDay).toBeNull();
    expect(summary.todos).toEqual([{ kind: "add_payout_details" }]);
    expect(summary.rest).toEqual({ questions: 0, guides: 0, payout: false });
    expect(summary.timeline).toEqual({ rows: [], moreHouses: 0 });
    expect(summary.houses).toEqual([]);
    expect(summary.date).toBe(dayWindow(CR).today);
  });
});

describe("a working day (FR-006 to FR-008)", () => {
  beforeAll(async () => {
    for (const name of ["Casa Colibrí", "Cabina del Cerro"]) {
      const created = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/properties", {
        ...READY_FACTS,
        name,
      });
      expect(created.statusCode, created.body).toBe(201);
      if (name === "Casa Colibrí") casa = (created.json() as PropertyDetail).id;
      else cerro = (created.json() as PropertyDetail).id;
    }
    // Cerro sits in UTC−6 by its own zone; its "today" may differ from UTC's around midnight.
    await db.query(`UPDATE property SET time_zone = 'America/Guatemala' WHERE id = $1`, [cerro]);
    const casaDay = dayWindow(READY_FACTS.timeZone);
    const cerroDay = dayWindow("America/Guatemala");
    const arriving = await insertStay(db, team.workspaceId, casa, {
      checkInDate: casaDay.today,
      checkoutDate: addDays(casaDay.today, 3),
      guestCount: 2,
      guestName: "Sofía Quesada Rojas",
    });
    // The same booking seen again in another calendar: Calendario counts it once, and so does Inicio.
    const twin = await insertStay(db, team.workspaceId, casa, {
      checkInDate: casaDay.today,
      checkoutDate: addDays(casaDay.today, 3),
    });
    await db.query(`UPDATE stay SET duplicate_of_id = $2 WHERE id = $1`, [twin, arriving]);
    await insertStay(db, team.workspaceId, casa, {
      checkInDate: casaDay.today,
      checkoutDate: addDays(casaDay.today, 2),
      status: "cancelled",
    });
    await insertStay(db, team.workspaceId, cerro, {
      checkInDate: addDays(cerroDay.today, -3),
      checkoutDate: cerroDay.tomorrow,
      channel: "Airbnb",
      mayBeBlock: true,
    });
    await insertStay(db, team.workspaceId, cerro, {
      checkInDate: addDays(cerroDay.today, 5),
      checkoutDate: addDays(cerroDay.today, 7),
    });
    await aWaitingRequest(casa, { extraEn: "Breakfast", expiresInHours: 30 });
    await aWaitingRequest(cerro, { extraEn: "Breakfast", expiresInHours: 6 });
    // Expired but not swept yet: it still waits, and its past hour is never «the first to expire».
    await aWaitingRequest(cerro, { extraEn: "Breakfast", expiresInHours: -1 });
    const resolved = await aQuestion(casa);
    await aQuestion(cerro);
    await db.query(
      `INSERT INTO question_resolution (trace_id, workspace_id, outcome) VALUES ($1, $2, 'discarded')`,
      [resolved, team.workspaceId],
    );
  });

  it("counts today's arrivals, pending requests and pending questions", async () => {
    const summary = await home();
    expect(summary.tiles).toMatchObject({
      arrivingToday: 1,
      pendingRequests: 3,
      pendingQuestions: 1,
      distinctQuestions: 1,
      purchasesThisMonth: 0,
    });
  });

  it("shows a possible block as Calendario does, and never counts it as an arrival", async () => {
    const { today, tomorrow } = dayWindow("America/Guatemala");
    const before = await home();
    const blocks: string[] = [];
    for (const checkInDate of [today, addDays(tomorrow, 1)]) {
      blocks.push(
        await insertStay(db, team.workspaceId, cerro, {
          checkInDate,
          checkoutDate: addDays(checkInDate, 1),
          mayBeBlock: true,
        }),
      );
    }
    const after = await home();
    expect(after.tiles).toEqual(before.tiles);
    expect(after.nextDay).toEqual(before.nextDay);
    expect(after.houses.map((house) => house.nextArrival)).toEqual(
      before.houses.map((house) => house.nextArrival),
    );
    expect(
      after.movements.find((m) => m.kind === "arrives" && m.stayId === blocks[0]),
    ).toMatchObject({ day: "today", mayBeBlock: true });
    const drawn = after.timeline.rows.find((row) => row.propertyId === cerro)!.stays;
    expect(drawn.filter((stay) => blocks.includes(stay.stayId))).toHaveLength(2);
    await db.query(`DELETE FROM stay WHERE id = ANY($1)`, [blocks]);
  });

  it("gives each tile its context: the next arrival and the first request to expire", async () => {
    const { tiles } = await home();
    expect(tiles.nextArrival).toBe(addDays(dayWindow("America/Guatemala").today, 5));
    expect(tiles.firstExpiry).toMatchObject({ timeZone: "America/Guatemala", together: false });
    const hours = (Date.parse(tiles.firstExpiry!.at) - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(5.5);
    expect(hours).toBeLessThan(6.1);
  });

  it("names the next day with arrivals after tomorrow, with no guest on it", async () => {
    const { nextDay } = await home();
    expect(nextDay).toEqual({
      date: addDays(dayWindow("America/Guatemala").today, 5),
      stays: 1,
      houses: 1,
      everyHouse: false,
      propertyName: "Cabina del Cerro",
    });
  });

  it("draws the 14 days of each house, each booking once and no cancelled stay", async () => {
    const { timeline, date } = await home();
    expect(timeline.moreHouses).toBe(0);
    expect(timeline.rows.map((row) => row.propertyName)).toEqual([
      "Cabina del Cerro",
      "Casa Colibrí",
    ]);
    const [cerroRow, casaRow] = timeline.rows;
    // Today's arrival and the request's stay, ten days ahead.
    expect(casaRow!.stays).toHaveLength(2);
    expect(casaRow!.stays[0]).toMatchObject({
      guestName: "Sofía",
      guests: 2,
      mayBeBlock: false,
      checkInDate: date,
      checkoutDate: addDays(date, 3),
    });
    expect(cerroRow!.stays[0]).toMatchObject({ guestName: null, mayBeBlock: true });
    expect(JSON.stringify(timeline)).not.toContain("Quesada");
  });

  it("shows the houses as Propiedades orders them, with today's guest and the month's opens", async () => {
    const { today } = dayWindow(READY_FACTS.timeZone);
    for (const [day, opens] of [
      [today, 4],
      [addDays(`${today.slice(0, 7)}-01`, -1), 9],
    ] as const) {
      await db.query(
        `INSERT INTO guide_open_daily (workspace_id, property_id, day, link_kind, opens)
         VALUES ($1, $2, $3, 'property', $4)`,
        [team.workspaceId, casa, day, opens],
      );
    }
    const { houses } = await home();
    expect(houses.map((house) => house.name)).toEqual(["Cabina del Cerro", "Casa Colibrí"]);
    expect(houses[1]).toMatchObject({
      propertyId: casa,
      cover: null,
      published: false,
      today,
      occupiedUntil: addDays(today, 3),
      nextArrival: addDays(dayWindow(CR).today, 10),
      opensThisMonth: 4,
    });
    expect(houses[0]).toMatchObject({
      occupiedUntil: dayWindow("America/Guatemala").tomorrow,
      opensThisMonth: 0,
    });
  });

  it("lists today's and tomorrow's movements in each house's time zone", async () => {
    const summary = await home();
    expect(summary.movements).toEqual([
      expect.objectContaining({
        day: "today",
        date: dayWindow(READY_FACTS.timeZone).today,
        kind: "arrives",
        propertyId: casa,
        guests: 2,
        guestName: "Sofía",
        mayBeBlock: false,
      }),
      expect.objectContaining({
        day: "tomorrow",
        kind: "leaves",
        propertyId: cerro,
        propertyName: "Cabina del Cerro",
        channel: "Airbnb",
        guestName: null,
        mayBeBlock: true,
      }),
    ]);
  });

  it("lists what to do, five rows at most, and counts what they leave out", async () => {
    for (let i = 0; i < 2; i += 1) {
      await insertProperty(db, team.workspaceId, { name: `Casa extra ${i}` });
    }
    // Asked three times in two houses, and once each: the most repeated two get a row.
    for (const house of [casa, cerro, cerro]) await aQuestion(house, "¿Hay secadora de pelo?");
    await aQuestion(casa, "¿Tienen cuna?");
    await aQuestion(cerro, "¿Dónde dejo la basura?");
    const summary = await home();
    // The two houses made directly have no guide row, so they count as unfinished too.
    expect(summary.todos.map((todo) => todo.kind)).toEqual([
      "approve_requests",
      "answer_question",
      "answer_question",
      "finish_guide",
      "finish_guide",
    ]);
    expect(summary.todos[0]).toEqual({
      kind: "approve_requests",
      count: 3,
      extraName: "Desayuno",
      firstExpiry: summary.tiles.firstExpiry,
    });
    expect(summary.todos[1]).toMatchObject({
      text: "¿Hay secadora de pelo?",
      count: 3,
      houses: 2,
      propertyName: null,
    });
    expect(summary.todos[2]).toMatchObject({
      text: "¿Dónde dejo la basura?",
      count: 1,
      houses: 1,
      propertyName: "Cabina del Cerro",
    });
    expect(summary.todos[3]).toMatchObject({ published: false, moreMissing: expect.any(Boolean) });
    expect(summary.tiles).toMatchObject({ pendingQuestions: 6, distinctQuestions: 4 });
    // «¿Tienen cuna?» and the question with no text; two guides; the payout details.
    expect(summary.rest).toEqual({ questions: 2, guides: 2, payout: true });
    expect(summary.steps.find((step) => step.key === "calendar")?.done).toBe(true);
    expect(summary.steps.find((step) => step.key === "property")?.done).toBe(true);
  });

  it("reads an extra's name in the member's language, and none when the extras differ", async () => {
    const name = async (query: string) => {
      const todo = (await home(team.owner, team.workspaceId, query)).todos[0];
      return todo?.kind === "approve_requests" ? todo.extraName : undefined;
    };
    expect(await name("?lang=en")).toBe("Breakfast");
    expect(await name("?lang=xx")).toBe("Desayuno");
    await aWaitingRequest(casa, { extra: "Salida tarde", expiresInHours: 40 });
    expect(await name("")).toBeNull();
  });

  it("shapes the answer for an invitado: no month's share, no payout step or to-do", async () => {
    const summary = await home(team.agent);
    // By its keys: absent from the answer, not just hidden on the page (AC-SEC-003).
    expect(Object.keys(summary.tiles).sort()).toEqual([
      "arrivingToday",
      "distinctQuestions",
      "firstExpiry",
      "nextArrival",
      "pendingQuestions",
      "pendingRequests",
    ]);
    expect(summary.rest.payout).toBe(false);
    // The first name is what Calendario already shows every member (spec 036a).
    expect(summary.movements[0]?.guestName).toBe("Sofía");
    expect(summary.steps.map((step) => step.key)).not.toContain("payout");
    expect(summary.todos.map((todo) => todo.kind)).not.toContain("add_payout_details");
    expect((await home(team.admin)).tiles.generatedThisMonthCrc).toBe(0);
  });

  it("shows the same month's share as Ganancias", async () => {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
         time_zone, latitude, longitude, created_by)
       VALUES ($1, 'Casa Valparaíso', ARRAY['es'], 'ready', 'manual', 'CL', 'America/Santiago',
         $2, $3, $4) RETURNING id`,
      [team.workspaceId, VALPARAISO.latitude, VALPARAISO.longitude, team.owner.userId],
    );
    const shop = await insertBusiness(db, {
      name: "Picada Valparaíso Inicio",
      country: "CL",
      ...VALPARAISO,
    });
    await insertPurchase(
      db,
      {
        workspaceId: team.workspaceId,
        propertyId: rows[0]!.id,
        timeZone: "America/Santiago",
        ...VALPARAISO,
      },
      shop,
    );
    const summary = await home();
    const earnings = (
      await wsApi(ctx, team.owner, "GET", team.workspaceId, "/earnings")
    ).json() as HostEarnings;
    expect(summary.tiles.generatedThisMonthCrc).toBeGreaterThan(0);
    expect(summary.tiles.generatedThisMonthCrc).toBe(earnings.tiles.generatedCrc);
    expect(summary.tiles.purchasesThisMonth).toBe(1);
  });

  it("reads Inicio in at most 10 queries beyond the route's own", async () => {
    const count = queryCounter(ctx);
    const baseline = await count(async () => {
      const response = await wsApi(ctx, team.owner, "GET", team.workspaceId, "/questions?status=x");
      expect(response.statusCode).toBe(422);
    });
    const reading = await count(() => home());
    expect(reading - baseline).toBeLessThanOrEqual(10);
  });
});

describe("other workspaces and signed-out callers (SEC-14)", () => {
  it("shows nothing of another workspace's houses, stays, opens, requests or questions", async () => {
    const other = await seedTeam(ctx, db, "inicio-vecino");
    const own = await insertProperty(db, other.workspaceId, { name: "Casa del Vecino" });
    const { today } = dayWindow(CR);
    await insertStay(db, other.workspaceId, own, {
      checkInDate: today,
      checkoutDate: addDays(today, 2),
      guestName: "Ximena Vecina",
    });
    await db.query(
      `INSERT INTO guide_open_daily (workspace_id, property_id, day, link_kind, opens)
       VALUES ($1, $2, $3, 'property', 77)`,
      [other.workspaceId, own, today],
    );
    const before = await home();
    await aQuestion(own, "¿Hay piscina?", other.workspaceId);
    expect(await home()).toEqual(before);
    expect(JSON.stringify(before)).not.toMatch(/Vecin|Ximena/);
    const theirs = await home(other.owner, other.workspaceId);
    expect(theirs.houses.map((house) => [house.name, house.opensThisMonth])).toEqual([
      ["Casa del Vecino", 77],
    ]);
    expect(theirs.tiles).toMatchObject({ arrivingToday: 1, pendingRequests: 0 });
    expect(theirs.movements[0]).toMatchObject({ guestName: "Ximena" });
  });

  it("answers 404 to another workspace's member and 401 when signed out", async () => {
    const other = await seedTeam(ctx, db, "inicio-otro");
    const outsider = await wsApi(ctx, other.owner, "GET", team.workspaceId, "/home");
    expect(outsider.statusCode).toBe(404);
    const signedOut = await wsApi(
      ctx,
      { email: "", cookie: "", userId: "" },
      "GET",
      team.workspaceId,
      "/home",
    );
    expect(signedOut.statusCode).toBe(401);
  });
});
