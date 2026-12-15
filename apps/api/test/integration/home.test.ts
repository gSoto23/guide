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
 * Inicio (spec 032a US1, T011; contracts/host-api.md): the tiles, today's and tomorrow's
 * movements in each house's time zone, the to-dos and the first steps, shaped by role. The
 * month's share is checked against Ganancias. Fictional houses; the purchase is in Chile, where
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

const home = async (member = team.owner, workspaceId = team.workspaceId) => {
  const response = await wsApi(ctx, member, "GET", workspaceId, "/home");
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as HomeSummary;
};

async function aWaitingRequest(propertyId: string): Promise<void> {
  const { today } = dayWindow(CR);
  const stayId = await insertStay(db, team.workspaceId, propertyId, {
    checkInDate: addDays(today, 10),
    checkoutDate: addDays(today, 12),
  });
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO extra (workspace_id, property_id, source_language, name, price, currency)
     VALUES ($1, $2, 'es', '{"es": "Desayuno"}', 12, 'USD') RETURNING id`,
    [team.workspaceId, propertyId],
  );
  await db.query(
    `INSERT INTO service_request (workspace_id, property_id, stay_id, extra_id, extra_name,
       source_language, price, currency, status, expires_at)
     VALUES ($1, $2, $3, $4, '{"es": "Desayuno"}', 'es', 12, 'USD', 'waiting',
       now() + interval '1 day')`,
    [team.workspaceId, propertyId, stayId, rows[0]!.id],
  );
}

async function aQuestion(propertyId: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `WITH c AS (
       INSERT INTO conversation (workspace_id, property_id, cookie_hash, language, status,
         needs_host_reason)
       VALUES ($1, $2, md5(random()::text) || md5(random()::text), 'es', 'needs_host',
         'not_confident') RETURNING id)
     INSERT INTO agent_trace (workspace_id, conversation_id, decision, reason)
     SELECT $1, c.id, 'held', 'not_confident' FROM c RETURNING id`,
    [team.workspaceId, propertyId],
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
      pendingRequests: 0,
      pendingQuestions: 0,
      generatedThisMonthCrc: 0,
    });
    expect(summary.movements).toEqual([]);
    expect(summary.todos).toEqual([{ kind: "add_payout_details" }]);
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
    await insertStay(db, team.workspaceId, casa, {
      checkInDate: casaDay.today,
      checkoutDate: addDays(casaDay.today, 3),
      guestCount: 2,
    });
    await insertStay(db, team.workspaceId, casa, {
      checkInDate: casaDay.today,
      checkoutDate: addDays(casaDay.today, 2),
      status: "cancelled",
    });
    await insertStay(db, team.workspaceId, cerro, {
      checkInDate: addDays(cerroDay.today, -3),
      checkoutDate: cerroDay.tomorrow,
      channel: "Airbnb",
    });
    await insertStay(db, team.workspaceId, cerro, {
      checkInDate: addDays(cerroDay.today, 5),
      checkoutDate: addDays(cerroDay.today, 7),
    });
    await aWaitingRequest(casa);
    await aWaitingRequest(cerro);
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
      pendingRequests: 2,
      pendingQuestions: 1,
    });
  });

  it("lists today's and tomorrow's movements in each house's time zone", async () => {
    const summary = await home();
    expect(summary.movements).toEqual([
      expect.objectContaining({ day: "today", kind: "arrives", propertyId: casa, guests: 2 }),
      expect.objectContaining({
        day: "tomorrow",
        kind: "leaves",
        propertyId: cerro,
        propertyName: "Cabina del Cerro",
        channel: "Airbnb",
      }),
    ]);
  });

  it("lists what to do, three guides at most, then how many more", async () => {
    for (let i = 0; i < 2; i += 1) {
      await insertProperty(db, team.workspaceId, { name: `Casa extra ${i}` });
    }
    const summary = await home();
    // The two houses made directly have no guide row, so they count as unfinished too.
    expect(summary.todos.map((todo) => todo.kind)).toEqual([
      "approve_requests",
      "answer_questions",
      "finish_guide",
      "finish_guide",
      "finish_guide",
      "more_guides",
      "add_payout_details",
    ]);
    expect(summary.todos[0]).toEqual({ kind: "approve_requests", count: 2 });
    expect(summary.todos[1]).toEqual({ kind: "answer_questions", count: 1 });
    expect(summary.todos[5]).toEqual({ kind: "more_guides", count: 1 });
    expect(summary.steps.find((step) => step.key === "calendar")?.done).toBe(true);
    expect(summary.steps.find((step) => step.key === "property")?.done).toBe(true);
  });

  it("shapes the answer for an invitado: no month's share, no payout step or to-do", async () => {
    const summary = await home(team.agent);
    expect(summary.tiles.generatedThisMonthCrc).toBeUndefined();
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
  });

  it("reads Inicio in at most 8 queries beyond the route's own", async () => {
    const count = queryCounter(ctx);
    const baseline = await count(async () => {
      const response = await wsApi(ctx, team.owner, "GET", team.workspaceId, "/questions?status=x");
      expect(response.statusCode).toBe(422);
    });
    const reading = await count(() => home());
    expect(reading - baseline).toBeLessThanOrEqual(8);
  });
});

describe("other workspaces and signed-out callers (SEC-14)", () => {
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
