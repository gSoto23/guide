import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { AdminSummary } from "@guidesk/contracts";
import { costaRicaDate } from "@guidesk/domain";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { aCode, aPurchase, aTill, type AuditPlace, type Till } from "./audit-helpers.js";
import { insertBusiness, insertZone } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { seedTeam } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 033 US1 (T011; FR-001 to FR-007, SC-001): «Resumen» for staff only. The month's tiles and
 * «Ventas por comercio» count live purchases by the phone's time in Costa Rica, demo ones only on
 * request; «Pendientes» is as of now. Fictional businesses in Lima, in a month no other test uses;
 * the pending counts are compared before and after, since other files add their own.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff: { email: string; cookie: string; userId: string };
let place: AuditPlace;
let demoPlace: AuditPlace;
const tills: Till[] = [];
let demoTill: Till;

const LIMA = { latitude: -12.0464, longitude: -77.0428 };
const MONTH = "2022-02";

const summary = async (query = "", cookie = staff.cookie) => {
  const response = await adminCall(ctx, cookie, "GET", `/summary${query}`);
  expect(response.statusCode).toBe(200);
  return response.json() as AdminSummary;
};

async function buy(till: Till, deviceTime: string, totalCrc: number): Promise<string> {
  // A demo business only takes codes from demo houses (spec 031b FR-004).
  const from = till === demoTill ? demoPlace : place;
  return aPurchase(db, till, await aCode(db, from), {
    deviceTime: new Date(deviceTime),
    totalCrc,
    ...LIMA,
  });
}

async function aHouse(workspaceId: string, createdBy: string, name: string): Promise<AuditPlace> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, $2, ARRAY['es'], 'ready', 'manual', 'PE', 'America/Lima', $3, $4, $5)
     RETURNING id`,
    [workspaceId, name, LIMA.latitude, LIMA.longitude, createdBy],
  );
  return { workspaceId, propertyId: rows[0]!.id };
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = await staffAccount(ctx, db, { passkey: true });
  const team = await seedTeam(ctx, db, "resumen");
  await insertZone(db, "lima-033s", "Lima", "LMS", LIMA, 15);
  place = await aHouse(team.workspaceId, team.owner.userId, "Casa Lima Resumen");
  const demoTeam = await seedTeam(ctx, db, "resumen-demo");
  await db.query(`UPDATE workspace SET demo = true WHERE id = $1`, [demoTeam.workspaceId]);
  demoPlace = await aHouse(demoTeam.workspaceId, demoTeam.owner.userId, "Casa Lima Demo");
  for (const name of [
    "Cevichería Uno",
    "Anticuchos Dos",
    "Café Tres",
    "Picantería Cuatro",
    "Juguería Cinco",
  ]) {
    tills.push(await aTill(db, await insertBusiness(db, { name, country: "PE", ...LIMA })));
  }
  demoTill = await aTill(
    db,
    await insertBusiness(db, { name: "Demo Lima", country: "PE", demo: true, ...LIMA }),
  );

  // February 2022 in Costa Rica runs from 06:00 UTC on the 1st to 06:00 UTC on 1 March.
  for (let i = 0; i < 3; i++) await buy(tills[0]!, "2022-02-10T15:00:00Z", 10_000);
  await buy(tills[0]!, "2022-03-01T05:30:00Z", 1_000); // 23:30 on 28 February in Costa Rica
  for (let i = 0; i < 2; i++) await buy(tills[1]!, "2022-02-11T15:00:00Z", 8_000);
  await buy(tills[1]!, "2022-02-01T05:30:00Z", 7_000); // 23:30 on 31 January: not February
  await buy(tills[2]!, "2022-02-12T15:00:00Z", 6_000);
  const cancelled = await buy(tills[2]!, "2022-02-12T16:00:00Z", 9_000);
  await db.query(`UPDATE purchase SET cancelled_at = now() WHERE id = $1`, [cancelled]);
  await buy(tills[3]!, "2022-02-13T15:00:00Z", 4_000);
  await buy(tills[4]!, "2022-02-14T15:00:00Z", 2_000);
  await buy(demoTill, "2022-02-15T15:00:00Z", 50_000);
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("GET /v1/admin/summary (A1)", () => {
  it("answers staff only", async () => {
    const host = await signIn(ctx, uniqueEmail("no-staff"));
    expect((await adminCall(ctx, host, "GET", "/summary")).statusCode).toBe(404);
    const bad = await adminCall(ctx, staff.cookie, "GET", "/summary?month=2022-13");
    expect(bad.statusCode).toBe(422);
  });

  it("counts the month's live purchases by Costa Rica day, with the top four and the rest", async () => {
    const result = await summary(`?month=${MONTH}`);
    expect(result.month).toBe(MONTH);
    expect(result.asOfDay).toBeNull();
    expect(result.tiles.purchases).toBe(9);
    expect(result.tiles.salesCrc).toBe(59_000);
    expect(result.sales.top.map((row) => [row.business.name, row.salesCrc])).toEqual([
      ["Cevichería Uno", 31_000],
      ["Anticuchos Dos", 16_000],
      ["Café Tres", 6_000],
      ["Picantería Cuatro", 4_000],
    ]);
    expect(result.sales.others).toEqual({ count: 1, salesCrc: 2_000 });

    const { rows } = await db.query<{ host: number; guidesk: number }>(
      `SELECT sum(host_commission_crc)::int AS host, sum(guidesk_commission_crc)::int AS guidesk
         FROM purchase
        WHERE business_id = ANY($1::uuid[]) AND cancelled_at IS NULL
          AND device_time >= '2022-02-01T06:00:00Z' AND device_time < '2022-03-01T06:00:00Z'`,
      [tills.map((till) => till.businessId)],
    );
    expect(result.split).toEqual({ hostCrc: rows[0]!.host, guideskCrc: rows[0]!.guidesk });
    expect(result.tiles.commissionCrc).toBe(rows[0]!.host + rows[0]!.guidesk);
    expect(result.tiles.commissionCrc).toBeGreaterThan(0);
  });

  it("adds demo businesses only when asked", async () => {
    const result = await summary(`?month=${MONTH}&includeDemo=true`);
    expect(result.tiles.purchases).toBe(10);
    expect(result.tiles.salesCrc).toBe(109_000);
    expect(result.sales.top[0]).toMatchObject({
      business: { name: "Demo Lima", demo: true },
      salesCrc: 50_000,
    });
  });

  it("offers this month and the twelve before it, and says how far into this month it is", async () => {
    const result = await summary();
    const today = costaRicaDate(new Date());
    expect(result.month).toBe(today.slice(0, 7));
    expect(result.months).toHaveLength(13);
    expect(result.months[0]).toBe(today.slice(0, 7));
    expect(result.asOfDay).toBe(Number(today.slice(8, 10)));
    expect(result.tiles.businessesActive).toBeGreaterThanOrEqual(5);
    expect(result.tiles.businessesInNetwork).toBeGreaterThanOrEqual(result.tiles.businessesActive);
  });

  it("counts what waits for staff now, whatever the month", async () => {
    const before = await summary(`?month=${MONTH}`);
    const [b1, , , , b5] = tills;
    await db.query(
      `INSERT INTO audit_warning (rule, business_id, detail) VALUES ('business_paused', $1, '{}')`,
      [b1!.businessId],
    );
    // A kilometre away from the shop: flagged.
    await aPurchase(db, b1!, await aCode(db, place), {
      deviceTime: new Date(Date.now() - 60 * 60_000),
      latitude: LIMA.latitude + 0.009,
      longitude: LIMA.longitude,
    });
    const code = await aCode(db, place);
    await db.query(
      `INSERT INTO missing_purchase_report (workspace_id, benefit_code_id, business_id,
         purchase_date, approx_amount_crc)
       VALUES ($1, $2, $3, current_date, 5000)`,
      [place.workspaceId, code.codeId, b5!.businessId],
    );
    await db.query(
      `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc,
         commission_crc, credits_crc, total_crc, invoice_reference, status, due_on, issued_at)
       VALUES ($1, '2022-01', 1, 10000, 800, 0, 800, 'SIM-202201-033001', 'overdue',
         '2022-02-10', '2022-02-01T08:00:00Z')`,
      [b5!.businessId],
    );
    // Three valid validations over a day old this month, with no purchase: «no registra».
    const monthStart = new Date(`${costaRicaDate(new Date()).slice(0, 7)}-01T06:00:00Z`);
    const dayAgo = new Date(Date.now() - 25 * 60 * 60_000);
    const room = dayAgo >= monthStart;
    for (let i = 0; i < 3; i++) {
      await db.query(
        `INSERT INTO code_validation (business_id, business_access_id, result, code,
           benefit_code_id, workspace_id, offer_id, created_at)
         VALUES ($1, $2, 'valid', $3, $4, $5, $6, $7)`,
        [
          b5!.businessId,
          b5!.accessId,
          code.code,
          code.codeId,
          code.workspaceId,
          b5!.offerId,
          dayAgo,
        ],
      );
    }

    const result = await summary(`?month=${MONTH}`);
    expect(result.pending.warnings - before.pending.warnings).toBe(1);
    expect(result.pending.invoices.count - before.pending.invoices.count).toBe(1);
    expect(result.pending.invoices.flagged - before.pending.invoices.flagged).toBe(1);
    expect(result.pending.missing - before.pending.missing).toBe(1);
    expect(result.pending.overdue.count - before.pending.overdue.count).toBe(1);
    expect(result.pending.overdue.totalCrc - before.pending.overdue.totalCrc).toBe(800);
    expect(result.pending.notRegistering - before.pending.notRegistering).toBe(room ? 1 : 0);
    // The month's own figures did not move.
    expect(result.tiles).toEqual(before.tiles);
  });
});
