import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb, type DbHandle } from "../../src/index.js";
import { formatPilotMetrics, pilotMetrics } from "../../src/reports/pilot.js";

/**
 * The founder's pilot report (feature 010 T018, research R11): each metric over a sign-up cohort,
 * and an output with no names, emails, or IDs. The cohort sits in March 2025 so other tests' users
 * never fall in it. Fictional data only.
 */
let handle: DbHandle;
const FROM = "2025-03-03";
const TO = "2025-03-04";
const NOW = new Date("2025-06-30T12:00:00Z");
const names: string[] = [];
const ids: string[] = [];
/** The cohort account that owns only a demo workspace (feature 014). */
let demoOnlyWorkspace = "";

interface Host {
  userId: string;
  workspaceId: string;
  propertyId: string;
}

async function host(
  index: number,
  signUp: string,
  options: { publishAfterMinutes?: number; openOnDay?: number } = {},
): Promise<Host> {
  const db = handle.db;
  const userId = `pilot-${randomUUID()}`;
  const workspaceId = randomUUID();
  const name = `Anfitriona Piloto ${index}`;
  names.push(name, `${userId}@example.com`, `Espacio Piloto ${index}`, `Casa Piloto ${index}`);
  ids.push(userId, workspaceId);
  await db.execute(sql`
    INSERT INTO "user" (id, name, email, created_at)
    VALUES (${userId}, ${name}, ${`${userId}@example.com`}, ${signUp}::timestamptz)`);
  await db.execute(sql`
    INSERT INTO workspace (id, name, created_by, created_at)
    VALUES (${workspaceId}, ${`Espacio Piloto ${index}`}, ${userId}, ${signUp}::timestamptz)`);
  await db.execute(sql`
    INSERT INTO membership (workspace_id, user_id, role) VALUES (${workspaceId}, ${userId}, 'owner')`);
  const property = await db.execute<{ id: string }>(sql`
    INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, created_by)
    VALUES (${workspaceId}, ${`Casa Piloto ${index}`}, ARRAY['es'], 'ready', 'manual', ${userId})
    RETURNING id`);
  const propertyId = property.rows[0]!.id;
  ids.push(propertyId);
  if (options.publishAfterMinutes !== undefined) {
    const guide = await db.execute<{ id: string }>(sql`
      INSERT INTO guide (workspace_id, property_id) VALUES (${workspaceId}, ${propertyId}) RETURNING id`);
    await db.execute(sql`
      INSERT INTO guide_version (workspace_id, guide_id, number, cause, snapshot, snapshot_schema,
        languages, published_by, published_at)
      VALUES (${workspaceId}, ${guide.rows[0]!.id}, 1, 'publish', '{"schema":1,"languages":["es"],"sections":[]}',
        1, ARRAY['es'], ${userId},
        ${signUp}::timestamptz + make_interval(mins => ${options.publishAfterMinutes}))`);
  }
  if (options.openOnDay !== undefined) {
    await db.execute(sql`
      INSERT INTO guide_open_daily (workspace_id, property_id, day, link_kind, opens)
      VALUES (${workspaceId}, ${propertyId}, (${signUp}::timestamptz + make_interval(days => ${options.openOnDay}))::date, 'property', 3)`);
  }
  return { userId, workspaceId, propertyId };
}

async function questions(h: Host, decisions: string[], costMicros = 0): Promise<void> {
  const conversation = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO conversation (workspace_id, property_id, cookie_hash, language)
    VALUES (${h.workspaceId}, ${h.propertyId}, md5(random()::text) || md5(random()::text), 'es')
    RETURNING id`);
  for (const decision of decisions) {
    await handle.db.execute(sql`
      INSERT INTO agent_trace (workspace_id, conversation_id, decision, cost_usd_micros)
      VALUES (${h.workspaceId}, ${conversation.rows[0]!.id}, ${decision}, ${costMicros})`);
  }
}

async function stays(h: Host, opened: number, withRequest: number): Promise<void> {
  for (let i = 0; i < opened; i += 1) {
    const stay = await handle.db.execute<{ id: string }>(sql`
      INSERT INTO stay (workspace_id, property_id, source, check_in_date, checkout_date, channel, guide_opened_at)
      VALUES (${h.workspaceId}, ${h.propertyId}, 'manual', '2025-03-10', '2025-03-12', 'Directo', '2025-03-10T15:00:00Z')
      RETURNING id`);
    if (i >= withRequest) continue;
    await handle.db.execute(sql`
      INSERT INTO service_request (workspace_id, property_id, stay_id, extra_name, source_language,
        price, currency, status, expires_at)
      VALUES (${h.workspaceId}, ${h.propertyId}, ${stay.rows[0]!.id}, '{"es": "Recogida"}', 'es', 85, 'USD',
        'confirmed', '2025-03-11T00:00:00Z')`);
  }
}

/**
 * Spec 031b: what the demo seed adds around a demo workspace: a demo business with an owner, a stay
 * whose Benefits code is a demo code, a purchase with its invoice photo, a booking and a statement.
 */
async function demoNetworkActivity(workspaceId: string): Promise<void> {
  const db = handle.db;
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const owner = await db.execute<{ created_by: string }>(
    sql`SELECT created_by FROM workspace WHERE id = ${workspaceId}`,
  );
  const property = await db.execute<{ id: string }>(sql`
    INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, created_by,
      country, time_zone, latitude, longitude)
    VALUES (${workspaceId}, 'Casa Brisa Piloto', ARRAY['es'], 'ready', 'manual',
      ${owner.rows[0]!.created_by}, 'CR', 'America/Costa_Rica', 10.4755, -84.6185)
    RETURNING id`);
  const stay = await db.execute<{ id: string }>(sql`
    INSERT INTO stay (workspace_id, property_id, source, check_in_date, checkout_date, channel)
    VALUES (${workspaceId}, ${property.rows[0]!.id}, 'manual', ${day(-1)}, ${day(3)}, 'Directo')
    RETURNING id`);
  const code = await db.execute<{ id: string; code: string; demo: boolean }>(
    sql`SELECT id, code, demo FROM benefit_code WHERE stay_id = ${stay.rows[0]!.id}`,
  );
  expect(code.rows[0]!.demo).toBe(true);
  const shop = await db.execute<{ id: string }>(sql`
    INSERT INTO business (name, category, demo, booking_enabled)
    VALUES ('Soda Piloto Demo', 'food', true, true) RETURNING id`);
  const shopId = shop.rows[0]!.id;
  const offer = await db.execute<{ id: string }>(sql`
    INSERT INTO business_offer (business_id, guest_discount_bp, guidesk_commission_bp,
      host_commission_bp, condition_es, condition_en, valid_from)
    VALUES (${shopId}, 1000, 700, 500, 'En el local', 'In store', now() - interval '1 day')
    RETURNING id`);
  const access = await db.execute<{ id: string }>(sql`
    INSERT INTO business_access (business_id, email, role, status, activated_at)
    VALUES (${shopId}, ${`dueno-${randomUUID()}@example.com`}, 'owner', 'active', now())
    RETURNING id`);
  const validation = await db.execute<{ id: string }>(sql`
    INSERT INTO code_validation (business_id, business_access_id, benefit_code_id, workspace_id,
      code, result, offer_id)
    VALUES (${shopId}, ${access.rows[0]!.id}, ${code.rows[0]!.id}, ${workspaceId},
      ${code.rows[0]!.code}, 'valid', ${offer.rows[0]!.id})
    RETURNING id`);
  const photoId = randomUUID();
  await db.execute(sql`
    INSERT INTO invoice_photo (id, business_id, validation_id, business_access_id, declared_type,
      declared_size, upload_key)
    VALUES (${photoId}, ${shopId}, ${validation.rows[0]!.id}, ${access.rows[0]!.id}, 'image/jpeg',
      100, ${`uploads/${shopId}/${photoId}`})`);
  await db.execute(sql`
    INSERT INTO purchase (business_id, validation_id, send_id, total_crc, invoice_photo_id,
      latitude, longitude, accuracy_m, device_time, registered_by)
    VALUES (${shopId}, ${validation.rows[0]!.id}, gen_random_uuid(), 20000, ${photoId}, 10.4755,
      -84.6185, 10, now(), ${access.rows[0]!.id})`);
  await db.execute(sql`
    INSERT INTO booking (business_id, code_id, local_date, language, answer_by, over_at)
    VALUES (${shopId}, ${code.rows[0]!.id}, ${day(1)}, 'es', now() + interval '1 hour',
      now() + interval '1 day')`);
  await db.execute(sql`
    INSERT INTO business_statement (business_id, month, purchases_count, sales_crc, commission_crc,
      credits_crc, total_crc, invoice_reference, status, due_on)
    VALUES (${shopId}, '2025-03', 1, 20000, 2400, 0, 2400, 'DEMO-202503-000001', 'sent',
      '2025-04-10')`);
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  // Activated: published after 20 minutes, opened on day 2; retained by a sign-in on day 55.
  const ana = await host(1, "2025-03-03T14:00:00Z", { publishAfterMinutes: 20, openOnDay: 2 });
  // Published after 40 minutes, first opened on day 9 (too late), not retained.
  const beto = await host(2, "2025-03-03T16:00:00Z", { publishAfterMinutes: 40, openOnDay: 9 });
  // Never published; retained through a session refresh on day 58.
  const carla = await host(3, "2025-03-04T10:00:00Z");
  // Signed up outside the cohort.
  const outside = await host(4, "2025-03-06T10:00:00Z", { publishAfterMinutes: 5, openOnDay: 1 });
  await handle.db.execute(sql`
    INSERT INTO security_event (occurred_at, type, outcome, actor_user_id)
    VALUES ('2025-04-27T14:00:00Z', 'signin.succeeded', 'success', ${ana.userId})`);
  await handle.db.execute(sql`
    INSERT INTO "session" (id, token, user_id, expires_at, created_at, updated_at)
    VALUES (${randomUUID()}, ${randomUUID()}, ${carla.userId}, '2025-06-01T00:00:00Z',
      '2025-04-30T10:00:00Z', '2025-05-01T10:00:00Z')`);
  // 3 answered, 1 pointer, 2 held, 1 greeting (not a question): 4 of 6 automatic.
  await questions(ana, ["answered", "answered", "pointer", "held", "held", "greeting"], 2_000);
  await questions(beto, ["answered"], 1_000);
  await questions(outside, ["held", "held"], 50_000);
  await handle.db.execute(sql`
    INSERT INTO guide_ai_request (workspace_id, kind, model, cost_usd_micros, outcome)
    VALUES (${beto.workspaceId}, 'draft_listing', 'claude-test', 5000, 'ok')`);
  await stays(ana, 4, 1);
  await stays(beto, 1, 0);
  await stays(outside, 5, 5);

  // Feature 014: demo workspaces change nothing. One account in the cohort owns only a demo
  // workspace with full activity, and ana also owns a demo workspace with activity.
  const demoOnly = await host(5, "2025-03-03T18:00:00Z", { publishAfterMinutes: 1, openOnDay: 0 });
  await handle.db.execute(sql`UPDATE workspace SET demo = true WHERE id = ${demoOnly.workspaceId}`);
  demoOnlyWorkspace = demoOnly.workspaceId;
  await questions(demoOnly, ["answered", "answered"], 90_000);
  await stays(demoOnly, 3, 3);
  const anaDemoId = randomUUID();
  ids.push(anaDemoId);
  await handle.db.execute(sql`
    INSERT INTO workspace (id, name, created_by, created_at, demo)
    VALUES (${anaDemoId}, 'Demo · Guidesk', ${ana.userId}, '2025-03-03T15:00:00Z', true)`);
  await handle.db.execute(sql`
    INSERT INTO membership (workspace_id, user_id, role) VALUES (${anaDemoId}, ${ana.userId}, 'owner')`);
  const anaDemoProperty = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, created_by)
    VALUES (${anaDemoId}, 'Casa Demo', ARRAY['es'], 'ready', 'manual', ${ana.userId}) RETURNING id`);
  const anaDemo: Host = {
    userId: ana.userId,
    workspaceId: anaDemoId,
    propertyId: anaDemoProperty.rows[0]!.id,
  };
  await questions(anaDemo, ["held", "held", "held"], 70_000);
  await stays(anaDemo, 6, 6);

  // Feature 019: daily AI replies by the house's plan (spec 034a). ana's house (Free) 40 replies,
  // 10 from a top-up; beto's house (Pro) 20; the demo workspaces' replies and other cohorts never
  // count.
  await handle.db.execute(sql`UPDATE property SET plan = 'pro' WHERE id = ${beto.propertyId}`);
  for (const [h, replies, topUp, micros] of [
    [ana, 40, 10, 1_200_000],
    [beto, 20, 0, 400_000],
    [anaDemo, 99, 50, 9_000_000],
    [outside, 77, 0, 7_000_000],
  ] as const) {
    await handle.db.execute(sql`
      INSERT INTO chat_usage_daily (workspace_id, property_id, day, replies, top_up_replies, cost_usd_micros)
      VALUES (${h.workspaceId}, ${h.propertyId}, '2025-03-10', ${replies}, ${topUp}, ${micros})`);
  }
});

afterAll(async () => {
  await handle.pool.end();
});

describe("pilot metrics (feature 010 US5)", () => {
  // Feature 014 AC-SEC-004: the demo workspaces added in beforeAll leave every number unchanged.
  it("computes each metric for the cohort only, leaving demo workspaces out", async () => {
    const m = await pilotMetrics(handle.db, { from: FROM, to: TO }, NOW);
    expect(m.cohort).toEqual({ from: FROM, to: TO, signUps: 3 });
    expect(m.activation).toMatchObject({ numerator: 1, denominator: 3 });
    expect(m.timeToGuideMinutes).toMatchObject({ median: 30, published: 2 });
    // ana 3 automatic of 5 questions, beto 1 of 1: 4 of 6; greetings and other cohorts excluded.
    expect(m.automatedResolution).toMatchObject({ numerator: 4, denominator: 6 });
    expect(m.attachRate).toMatchObject({ numerator: 1, denominator: 5, value: 0.2 });
    expect(m.retentionDay60).toMatchObject({ numerator: 2, denominator: 3 });
    // (2,000 × 6 + 1,000 + 5,000) micros = US$0.018 over 5 stays.
    expect(m.aiCostPerStay.totalUsd).toBeCloseTo(0.018, 6);
    expect(m.aiCostPerStay.staysServed).toBe(5);
    expect(m.aiCostPerStay.perStayUsd).toBeCloseTo(0.0036, 6);
  });

  it("splits AI replies by the house's plan into allowances and top-ups, with the cost per reply (019 FR-015)", async () => {
    const m = await pilotMetrics(handle.db, { from: FROM, to: TO }, NOW);
    expect(m.aiRepliesByPlan).toEqual([
      {
        plan: "free",
        replies: 40,
        fromAllowance: 30,
        fromTopUps: 10,
        costUsd: 1.2,
        costPerReplyUsd: 0.03,
      },
      {
        plan: "pro",
        replies: 20,
        fromAllowance: 20,
        fromTopUps: 0,
        costUsd: 0.4,
        costPerReplyUsd: 0.02,
      },
    ]);
    expect(formatPilotMetrics(m)).toContain(
      "free: 40 replies (30 + 10); US$1.20; US$0.0300 per reply",
    );
  });

  it("leaves the demo network's purchases, bookings and statements out (spec 031b FR-023)", async () => {
    const before = await pilotMetrics(handle.db, { from: FROM, to: TO }, NOW);
    await demoNetworkActivity(demoOnlyWorkspace);
    expect(await pilotMetrics(handle.db, { from: FROM, to: TO }, NOW)).toEqual(before);
  });

  it("counts nobody as retained before day 60 has passed", async () => {
    const early = await pilotMetrics(
      handle.db,
      { from: FROM, to: TO },
      new Date("2025-04-20T00:00:00Z"),
    );
    expect(early.retentionDay60).toEqual({
      numerator: 0,
      denominator: 0,
      value: null,
      target: "≥ 70%",
    });
  });

  it("reads the cohort's days in Costa Rica time (spec 035 FR-037)", async () => {
    // 9 Feb 23:00 in Costa Rica (10 Feb in UTC): before the cohort.
    await host(6, "2025-02-10T05:00:00Z");
    // 10 Feb 23:00 in Costa Rica (11 Feb in UTC): still in the cohort.
    await host(7, "2025-02-11T05:00:00Z");
    const m = await pilotMetrics(handle.db, { from: "2025-02-10", to: "2025-02-10" }, NOW);
    expect(m.cohort.signUps).toBe(1);
  });

  it("prints aggregates without names, emails, or IDs", async () => {
    const m = await pilotMetrics(handle.db, { from: FROM, to: TO }, NOW);
    const text = `${formatPilotMetrics(m)}\n${JSON.stringify(m)}`;
    expect(text).toContain("Activation");
    expect(text).toContain("33.3% (1/3)");
    for (const value of [...names, ...ids]) expect(text).not.toContain(value);
    expect(text).not.toMatch(/@/);
  });
});
