import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  HEAVY_DAY_PURCHASES,
  HEAVY_SAME_BUSINESS_MINUTES,
  HEAVY_VALIDITY_PURCHASES,
} from "@guidesk/domain";
import {
  after,
  aCode,
  aPurchase,
  aTill,
  warningsOf,
  type AuditPlace,
  type Till,
} from "./audit-helpers.js";
import { insertBusiness, insertZone } from "./benefits-helpers.js";
import { systemQuery } from "./helpers.js";
import { seedTeam } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 033 US2 (T016; FR-010 to FR-013, SC-004): the `purchase_heavy_use` trigger raises one
 * warning per heavy-use pattern of a code, counting live purchases by device time, and never
 * changes the purchase or its points. Fictional businesses in Valparaíso.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let place: AuditPlace;
const tills: Till[] = [];

const VALPARAISO = { latitude: -33.0472, longitude: -71.6127 };
/** 09:00 in Costa Rica on a day no other test uses. */
const MORNING = new Date("2026-03-10T15:00:00Z");

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  const team = await seedTeam(ctx, db, "heavy");
  await insertZone(db, "valparaiso-033h", "Valparaíso", "VPH", VALPARAISO, 15);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa Valparaíso Prueba', ARRAY['es'], 'ready', 'manual', 'CL',
       'America/Santiago', $2, $3, $4)
     RETURNING id`,
    [team.workspaceId, VALPARAISO.latitude, VALPARAISO.longitude, team.owner.userId],
  );
  place = { workspaceId: team.workspaceId, propertyId: rows[0]!.id };
  for (const name of ["Café Cerro Alegre", "Picada Ascensor", "Heladería Muelle", "Bar Puerto"]) {
    tills.push(await aTill(db, await insertBusiness(db, { name, country: "CL", ...VALPARAISO })));
  }
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

const at = (till: Till, code: Awaited<ReturnType<typeof aCode>>, deviceTime: Date) =>
  aPurchase(db, till, code, { deviceTime, ...VALPARAISO });

describe("heavy_day (FR-010)", () => {
  it("raises one warning at a code's sixth live purchase of a Costa Rica day", async () => {
    const code = await aCode(db, place);
    const times = [0, 40, 80, 120, 160].map((minutes) => after(MORNING, minutes));
    for (const [index, time] of times.entries()) await at(tills[index % 4]!, code, time);
    expect(await warningsOf(db, code.codeId)).toEqual([]);

    const sixth = await at(tills[1]!, code, after(MORNING, 200));
    await at(tills[2]!, code, after(MORNING, 240));
    const warnings = await warningsOf(db, code.codeId);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({
      rule: "heavy_day",
      business_id: tills[1]!.businessId,
      purchase_id: sixth,
      detail: { day: "2026-03-10", purchases: HEAVY_DAY_PURCHASES },
      dedupe_key: `heavy_day:${code.codeId}:2026-03-10`,
    });
  });

  it("counts by the Costa Rica day and leaves cancelled purchases out", async () => {
    const code = await aCode(db, place);
    // 23:30 in Costa Rica on the 9th, then five on the 10th: no day reaches six.
    await at(tills[0]!, code, new Date("2026-03-10T05:30:00Z"));
    const ids: string[] = [];
    for (let i = 0; i < 5; i += 1) ids.push(await at(tills[i % 4]!, code, after(MORNING, i * 30)));
    await db.query(`UPDATE purchase SET cancelled_at = now() WHERE id = $1`, [ids[0]]);
    await at(tills[1]!, code, after(MORNING, 300));
    expect((await warningsOf(db, code.codeId)).map((w) => w.rule)).toEqual([]);
  });
});

describe("heavy_validity (FR-011)", () => {
  it("raises one warning at a code's sixteenth live purchase", async () => {
    const code = await aCode(db, place);
    // Four a day, on four days, a different business each time: no other rule fires.
    for (let i = 0; i < HEAVY_VALIDITY_PURCHASES - 1; i += 1) {
      await at(tills[i % 4]!, code, after(MORNING, Math.floor(i / 4) * 1440 + (i % 4) * 60));
    }
    expect(await warningsOf(db, code.codeId)).toEqual([]);
    await at(tills[3]!, code, after(MORNING, 3 * 1440 + 180));
    await at(tills[0]!, code, after(MORNING, 4 * 1440));
    const warnings = await warningsOf(db, code.codeId);
    expect(warnings.map((w) => [w.rule, w.detail])).toEqual([
      ["heavy_validity", { purchases: HEAVY_VALIDITY_PURCHASES }],
    ]);
  });
});

describe("heavy_same_business (FR-012)", () => {
  it("raises one warning for two purchases at one business within 10 minutes", async () => {
    const code = await aCode(db, place);
    await at(tills[0]!, code, MORNING);
    await at(tills[1]!, code, after(MORNING, 4));
    expect(await warningsOf(db, code.codeId)).toEqual([]);
    const second = await at(tills[0]!, code, after(MORNING, HEAVY_SAME_BUSINESS_MINUTES));
    await at(tills[0]!, code, after(MORNING, 15));
    const warnings = await warningsOf(db, code.codeId);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({
      rule: "heavy_same_business",
      business_id: tills[0]!.businessId,
      purchase_id: second,
      detail: { day: "2026-03-10", minutes: 10 },
    });
  });

  it("counts a queued purchase made earlier, and not one 11 minutes apart", async () => {
    const queued = await aCode(db, place);
    await at(tills[2]!, queued, after(MORNING, 30));
    await aPurchase(db, tills[2]!, queued, {
      deviceTime: after(MORNING, 25),
      arrivesAfterSeconds: 3 * 3600,
      ...VALPARAISO,
    });
    expect((await warningsOf(db, queued.codeId)).map((w) => w.detail)).toEqual([
      { day: "2026-03-10", minutes: 5 },
    ]);

    const apart = await aCode(db, place);
    await at(tills[3]!, apart, MORNING);
    await at(tills[3]!, apart, after(MORNING, 11));
    expect(await warningsOf(db, apart.codeId)).toEqual([]);
  });
});

describe("what the rules leave alone (FR-013, SC-004)", () => {
  it("keeps the purchase, its points and its code as registered, without slowing it", async () => {
    const code = await aCode(db, place);
    const started = performance.now();
    const ids: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      ids.push(
        await aPurchase(db, tills[0]!, code, {
          deviceTime: after(MORNING, i * 2),
          totalCrc: 12_000,
          ...VALPARAISO,
        }),
      );
    }
    const elapsed = performance.now() - started;
    const { rows } = await db.query<{
      total_crc: number;
      cancelled_at: Date | null;
      points: string;
    }>(
      `SELECT p.total_crc, p.cancelled_at,
         (SELECT coalesce(sum(e.points), 0) FROM points_entry e WHERE e.purchase_id = p.id) AS points
         FROM purchase p WHERE p.id = ANY($1::uuid[])`,
      [ids],
    );
    expect(rows.every((row) => row.total_crc === 12_000 && row.cancelled_at === null)).toBe(true);
    expect(rows.every((row) => Number(row.points) === 12)).toBe(true);
    const { rows: codes } = await db.query<{ revoked_at: Date | null }>(
      `SELECT revoked_at FROM benefit_code WHERE id = $1`,
      [code.codeId],
    );
    expect(codes[0]!.revoked_at).toBeNull();
    expect((await warningsOf(db, code.codeId)).map((w) => w.rule).sort()).toEqual([
      "heavy_day",
      "heavy_same_business",
    ]);
    // Six purchases with their validations and photos, in a test database: a loose guard.
    expect(elapsed).toBeLessThan(3000);
  });

  it("uses the domain's numbers", () => {
    const migration = readFileSync(
      fileURLToPath(
        new URL("../../../../packages/db/migrations/0064_admin_audit.sql", import.meta.url),
      ),
      "utf8",
    );
    expect(migration).toContain(`IF v_count >= ${HEAVY_DAY_PURCHASES} THEN`);
    expect(migration).toContain(`IF v_count >= ${HEAVY_VALIDITY_PURCHASES} THEN`);
    expect(migration).toContain(`interval '${HEAVY_SAME_BUSINESS_MINUTES} minutes'`);
  });
});
