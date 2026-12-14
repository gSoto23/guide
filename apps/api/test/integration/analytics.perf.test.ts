import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { insertBusiness } from "./benefits-helpers.js";
import { systemQuery, uniqueEmail } from "./helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Analytics timings (feature 010 T022, spec 032c T004, plan Performance Budget): a workspace with
 * 50 properties and 180 days of opens, questions (3 a day per property, 27,000 traces), stays,
 * request counts, and 5,000 network purchases with their earnings. The 90-day summary for the
 * workspace and a property answers within p95 ≤ 500 ms, and the questions list (spec 032a) within
 * p95 ≤ 300 ms, over 20 requests each. Fictional businesses in the Bahamas, where no other test file puts any; synthetic data only.
 */
const RUNS = 20;
const PURCHASES = 5_000;
const NASSAU = { latitude: 25.06, longitude: -77.345 };
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let firstProperty = "";

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "analytics-perf");
  const ws = team.workspaceId;
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country, time_zone)
     SELECT $1, 'Casa ' || n, ARRAY['es'], 'ready', 'manual', 'CR',
            CASE WHEN n % 5 = 0 THEN NULL ELSE 'America/Costa_Rica' END
       FROM generate_series(1, 50) AS n
     RETURNING id`,
    [ws],
  );
  firstProperty = rows[0]!.id;
  await db.query(
    `INSERT INTO guide_open_daily (workspace_id, property_id, day, link_kind, opens)
     SELECT $1, p.id, current_date - d, k, 1 + d % 7
       FROM property p, generate_series(0, 179) AS d, unnest(ARRAY['property', 'stay']) AS k
      WHERE p.workspace_id = $1`,
    [ws],
  );
  await db.query(
    `INSERT INTO conversation (workspace_id, property_id, cookie_hash, language)
     SELECT $1, p.id, md5(p.id::text) || md5(p.id::text || 'x'), 'es'
       FROM property p WHERE p.workspace_id = $1`,
    [ws],
  );
  await db.query(
    `INSERT INTO chat_message (workspace_id, conversation_id, seq, author, body, created_at)
     SELECT $1, c.id, d * 3 + q, 'guest', 'Pregunta de prueba ' || d || '-' || q,
            now() - make_interval(days => d, hours => q)
       FROM conversation c, generate_series(0, 179) AS d, generate_series(0, 2) AS q
      WHERE c.workspace_id = $1`,
    [ws],
  );
  await db.query(
    `INSERT INTO agent_trace (workspace_id, conversation_id, guest_message_id, classification,
       decision, reason, created_at)
     SELECT $1, m.conversation_id, m.id,
            jsonb_build_object('topic', (ARRAY['wifi', 'arrival', 'parking', 'checkout'])[1 + m.seq % 4]),
            (ARRAY['answered', 'answered', 'held', 'held', 'pointer'])[1 + m.seq % 5],
            CASE m.seq % 5 WHEN 2 THEN 'check_failed' WHEN 3 THEN 'not_confident' ELSE NULL END,
            m.created_at
       FROM chat_message m WHERE m.workspace_id = $1`,
    [ws],
  );
  await db.query(
    `INSERT INTO stay (workspace_id, property_id, source, check_in_date, checkout_date, channel, guide_opened_at)
     SELECT $1, p.id, 'manual', current_date - d, current_date - d + 3, 'Directo', now() - make_interval(days => d)
       FROM property p, generate_series(0, 179, 4) AS d
      WHERE p.workspace_id = $1`,
    [ws],
  );
  await db.query(
    `INSERT INTO service_request_daily (workspace_id, property_id, day, status, count)
     SELECT $1, p.id, current_date - d, s, 1
       FROM property p, generate_series(0, 179, 3) AS d, unnest(ARRAY['waiting', 'confirmed']) AS s
      WHERE p.workspace_id = $1`,
    [ws],
  );
  await seedPurchases(ws);
  await db.query(`ANALYZE`);
});

/**
 * 5,000 purchases at two businesses over 180 days, made with the codes of ten houses' current
 * stays, as the register makes them (validation, photo, purchase): the triggers credit each share.
 */
async function seedPurchases(ws: string): Promise<void> {
  await db.query(
    `UPDATE property SET latitude = $2, longitude = $3, country = 'BS'
      WHERE id IN (SELECT id FROM property WHERE workspace_id = $1 ORDER BY name LIMIT 10)`,
    [ws, NASSAU.latitude, NASSAU.longitude],
  );
  await db.query(
    `INSERT INTO stay (workspace_id, property_id, source, check_in_date, checkout_date, channel)
     SELECT $1, id, 'manual', current_date, current_date + 3, 'Directo'
       FROM property WHERE workspace_id = $1 AND latitude IS NOT NULL`,
    [ws],
  );
  const businesses = [
    await insertBusiness(db, { name: "Soda Nassau Rendimiento", country: "BS", ...NASSAU }),
    await insertBusiness(db, { name: "Café Nassau Rendimiento", country: "BS", ...NASSAU }),
  ];
  for (const [index, businessId] of businesses.entries()) {
    await db.query(
      `WITH access AS (
         INSERT INTO business_access (business_id, email, role) VALUES ($2, $3, 'cashier')
         RETURNING id),
       codes AS (
         SELECT c.id, c.code, row_number() OVER (ORDER BY c.id) - 1 AS n
           FROM benefit_code c WHERE c.workspace_id = $1 AND c.revoked_at IS NULL),
       slots AS (
         SELECT g AS n, codes.id AS code_id, codes.code
           FROM generate_series(0, $4::int - 1) AS g
           JOIN codes ON codes.n = g % (SELECT count(*) FROM codes)),
       validations AS (
         INSERT INTO code_validation (business_id, business_access_id, result, code,
           benefit_code_id, workspace_id, offer_id)
         SELECT $2, access.id, 'valid', slots.code, slots.code_id, $1, o.id
           FROM slots, access, business_offer o WHERE o.business_id = $2
         RETURNING id, business_access_id)
       INSERT INTO invoice_photo (id, business_id, validation_id, business_access_id,
         declared_type, declared_size, upload_key)
       SELECT gen_random_uuid(), $2, v.id, v.business_access_id, 'image/jpeg', 1000,
              'uploads/' || $2 || '/' || gen_random_uuid()
         FROM validations v`,
      [ws, businessId, uniqueEmail(`caja-rendimiento-${index}`), PURCHASES / 2],
    );
    await db.query(
      `INSERT INTO purchase (business_id, validation_id, send_id, total_crc, invoice_photo_id,
         latitude, longitude, accuracy_m, device_time, registered_by)
       SELECT $1, p.validation_id, gen_random_uuid(), 5000 + (row_number() OVER () % 40) * 1000,
              p.id, $2, $3, 10, now(), p.business_access_id
         FROM invoice_photo p WHERE p.business_id = $1`,
      [businessId, NASSAU.latitude, NASSAU.longitude],
    );
  }
  // Spread the purchases and their shares over 180 days, as the system role may.
  await db.query(
    `WITH spread AS (
       SELECT id, now() - make_interval(days => (row_number() OVER (ORDER BY id) % 180)::int) AS at
         FROM purchase WHERE workspace_id = $1)
     UPDATE purchase pu SET received_at = spread.at, device_time = spread.at
       FROM spread WHERE pu.id = spread.id`,
    [ws],
  );
  await db.query(
    `UPDATE host_earning e SET earned_at = pu.received_at
       FROM purchase pu WHERE pu.id = e.purchase_id AND e.workspace_id = $1`,
    [ws],
  );
}

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

function p95(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(0.95 * sorted.length) - 1)]!;
}

async function time(path: string): Promise<number> {
  const timings: number[] = [];
  for (let index = 0; index < RUNS; index += 1) {
    const started = performance.now();
    const response = await wsApi(ctx, team.owner, "GET", team.workspaceId, path);
    timings.push(performance.now() - started);
    expect(response.statusCode, response.body).toBe(200);
  }
  return p95(timings);
}

describe("Analytics timings (feature 010 plan)", () => {
  it("answers the workspace and property views and the questions list within budget", async () => {
    const traces = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM agent_trace WHERE workspace_id = $1`,
      [team.workspaceId],
    );
    expect(traces.rows[0]!.n).toBe(27_000);
    const purchases = await db.query<{ n: number; earned: number }>(
      `SELECT count(*)::int AS n, (SELECT count(*)::int FROM host_earning WHERE workspace_id = $1) AS earned
         FROM purchase WHERE workspace_id = $1`,
      [team.workspaceId],
    );
    expect(purchases.rows[0]).toEqual({ n: PURCHASES, earned: PURCHASES });
    const workspace = await time("/analytics?period=90");
    const property = await time(`/analytics?period=90&propertyId=${firstProperty}`);
    const unanswered = await time("/questions?status=pending");
    expect(workspace).toBeLessThanOrEqual(500);
    expect(property).toBeLessThanOrEqual(500);
    expect(unanswered).toBeLessThanOrEqual(300);
  });
});
