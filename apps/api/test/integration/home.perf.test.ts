import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { HomeSummary } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { queryCounter } from "./provider-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Inicio with many houses (spec 038 FR-021, plan Performance Budget): 300 houses with guides, 40
 * stays each around today, 60 days of opens, requests and questions. It answers within
 * p95 ≤ 500 ms over 20 requests, and runs the same queries as with one house. Synthetic data only.
 */
const RUNS = 20;
const HOUSES = 300;
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let large: TeamWorkspace;
let small: TeamWorkspace;

const read = async (team: TeamWorkspace) => {
  const response = await wsApi(ctx, team.owner, "GET", team.workspaceId, "/home");
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as HomeSummary;
};

async function seed(workspaceId: string, houses: number): Promise<void> {
  await db.query(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country, time_zone)
     SELECT $1, 'Casa ' || n, ARRAY['es'], 'ready', 'manual', 'CR',
            CASE WHEN n % 5 = 0 THEN NULL ELSE 'America/Costa_Rica' END
       FROM generate_series(1, $2::int) AS n`,
    [workspaceId, houses],
  );
  await db.query(
    `INSERT INTO guide (workspace_id, property_id, completeness)
     SELECT $1, id, 40 FROM property WHERE workspace_id = $1
     ON CONFLICT (property_id) DO UPDATE SET completeness = 40`,
    [workspaceId],
  );
  await db.query(
    `INSERT INTO guide_section (workspace_id, guide_id, kind, position, completeness)
     SELECT $1, g.id, k.kind, k.position, 30
       FROM guide g, unnest(ARRAY['wifi', 'house_rules', 'parking']) WITH ORDINALITY AS k(kind, position)
      WHERE g.workspace_id = $1
     ON CONFLICT DO NOTHING`,
    [workspaceId],
  );
  await db.query(
    `INSERT INTO stay (workspace_id, property_id, source, check_in_date, checkout_date, channel, guest_name)
     SELECT $1, p.id, 'manual', current_date + d * 3, current_date + d * 3 + 3, 'Directo', 'Sofía Prueba'
       FROM property p, generate_series(-20, 19) AS d
      WHERE p.workspace_id = $1`,
    [workspaceId],
  );
  await db.query(
    `INSERT INTO guide_open_daily (workspace_id, property_id, day, link_kind, opens)
     SELECT $1, p.id, current_date - d, 'property', 1 + d % 7
       FROM property p, generate_series(0, 59) AS d
      WHERE p.workspace_id = $1`,
    [workspaceId],
  );
  await db.query(
    `INSERT INTO conversation (workspace_id, property_id, cookie_hash, language, status, needs_host_reason)
     SELECT $1, p.id, md5(p.id::text) || md5(p.id::text || 'x'), 'es', 'needs_host', 'not_confident'
       FROM property p WHERE p.workspace_id = $1`,
    [workspaceId],
  );
  await db.query(
    `INSERT INTO chat_message (workspace_id, conversation_id, seq, author, body)
     SELECT $1, c.id, q, 'guest', 'Pregunta de prueba ' || q
       FROM conversation c, generate_series(1, 4) AS q WHERE c.workspace_id = $1`,
    [workspaceId],
  );
  await db.query(
    `INSERT INTO agent_trace (workspace_id, conversation_id, guest_message_id, decision, reason)
     SELECT $1, m.conversation_id, m.id, 'held', 'not_confident'
       FROM chat_message m WHERE m.workspace_id = $1`,
    [workspaceId],
  );
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  large = await seedTeam(ctx, db, "inicio-perf");
  small = await seedTeam(ctx, db, "inicio-una");
  await seed(large.workspaceId, HOUSES);
  await seed(small.workspaceId, 1);
  await db.query(`ANALYZE`);
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("Inicio with many houses", () => {
  it("answers within p95 ≤ 500 ms with 300 houses", async () => {
    const summary = await read(large);
    expect(summary.houses).toHaveLength(6);
    expect(summary.timeline).toMatchObject({ moreHouses: HOUSES - 10 });
    expect(summary.todos.length).toBeLessThanOrEqual(5);
    const times: number[] = [];
    for (let i = 0; i < RUNS; i += 1) {
      const start = performance.now();
      await read(large);
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.ceil(RUNS * 0.95) - 1]!;
    expect(p95, `p95 ${Math.round(p95)} ms`).toBeLessThanOrEqual(500);
  });

  it("runs the same number of queries with 1 house as with 300", async () => {
    const count = queryCounter(ctx);
    const one = await count(() => read(small));
    expect(await count(() => read(large))).toBe(one);
  });
});
