import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { AdminBadges, AdminSummary, BusinessDetail, BusinessList } from "@guidesk/contracts";
import { costaRicaDate } from "@guidesk/domain";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { aCode, aPurchase, aTill, type AuditPlace, type Till } from "./audit-helpers.js";
import { insertBusiness, insertZone } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { seedTeam } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 033 US1 (T011; FR-001 to FR-007, SC-001): «Resumen» for staff only. The month's tiles and
 * «Ventas por comercio» count live purchases by the phone's time in Costa Rica; «Pendientes» is as
 * of now. Fictional businesses in Lima, in a month no other test uses;
 * the pending counts are compared before and after, since other files add their own.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff: { email: string; cookie: string; userId: string };
let place: AuditPlace;
const tills: Till[] = [];

const LIMA = { latitude: -12.0464, longitude: -77.0428 };
const MONTH = "2022-02";
/** A month with exactly five businesses selling: the fifth is named, not «Otro comercio». */
const FIVE_MONTH = "2022-05";

const badges = async () => {
  const response = await adminCall(ctx, staff.cookie, "GET", "/badges");
  expect(response.statusCode).toBe(200);
  return response.json() as AdminBadges;
};

const summary = async (query = "", cookie = staff.cookie) => {
  const response = await adminCall(ctx, cookie, "GET", `/summary${query}`);
  expect(response.statusCode).toBe(200);
  return response.json() as AdminSummary;
};

async function buy(till: Till, deviceTime: string, totalCrc: number): Promise<string> {
  return aPurchase(db, till, await aCode(db, place), {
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
  for (const name of [
    "Cevichería Uno",
    "Anticuchos Dos",
    "Café Tres",
    "Picantería Cuatro",
    "Juguería Cinco",
    "Tamalería Seis",
  ]) {
    tills.push(await aTill(db, await insertBusiness(db, { name, country: "PE", ...LIMA })));
  }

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
  await buy(tills[5]!, "2022-02-15T15:00:00Z", 1_000);
  for (const [index, till] of tills.slice(0, 5).entries()) {
    await buy(till, "2022-05-10T15:00:00Z", 5_000 - index * 500);
  }
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("GET /v1/admin/summary (A1)", () => {
  it("answers staff only", async () => {
    const host = await signIn(ctx, uniqueEmail("no-staff"));
    expect((await adminCall(ctx, host, "GET", "/summary")).statusCode).toBe(404);
    expect((await adminCall(ctx, host, "GET", "/badges")).statusCode).toBe(404);
    const bad = await adminCall(ctx, staff.cookie, "GET", "/summary?month=2022-13");
    expect(bad.statusCode).toBe(422);
  });

  it("counts the month's live purchases by Costa Rica day, with the top four and the rest", async () => {
    const result = await summary(`?month=${MONTH}`);
    expect(result.month).toBe(MONTH);
    expect(result.asOfDay).toBeNull();
    expect(result.tiles.purchases).toBe(10);
    expect(result.tiles.salesCrc).toBe(60_000);
    expect(result.sales.top.map((row) => [row.business.name, row.salesCrc])).toEqual([
      ["Cevichería Uno", 31_000],
      ["Anticuchos Dos", 16_000],
      ["Café Tres", 6_000],
      ["Picantería Cuatro", 4_000],
    ]);
    expect(result.sales.others).toEqual({ count: 2, salesCrc: 3_000 });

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

  it("names a fifth business when it is the only one left, not «Otro comercio» (spec 039)", async () => {
    const result = await summary(`?month=${FIVE_MONTH}`);
    expect(result.sales.top.map((row) => [row.business.name, row.salesCrc])).toEqual([
      ["Cevichería Uno", 5_000],
      ["Anticuchos Dos", 4_500],
      ["Café Tres", 4_000],
      ["Picantería Cuatro", 3_500],
      ["Juguería Cinco", 3_000],
    ]);
    expect(result.sales.others).toBeNull();
  });

  it("refuses «Incluir demo», which spec 039 removed", async () => {
    const response = await adminCall(ctx, staff.cookie, "GET", `/summary?includeDemo=true`);
    expect(response.statusCode).toBe(422);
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
    expect(result.tiles.hostAccounts).toBeGreaterThanOrEqual(1);
    expect(result.tiles.hostProperties).toBeGreaterThanOrEqual(1);
  });

  it("splits the network's businesses into active, warned and incomplete (spec 039)", async () => {
    const before = await summary();
    // The test businesses have no photo: incomplete while active, warned once warned.
    const { rows } = await db.query<{ ready: number }>(
      `SELECT count(*)::int AS ready FROM network_image WHERE business_id = $1 AND status = 'ready'`,
      [tills[3]!.businessId],
    );
    expect(rows[0]!.ready).toBe(0);
    await db.query(
      `UPDATE business SET status = 'warned', status_reason = 'Prueba' WHERE id = $1`,
      [tills[3]!.businessId],
    );
    const after = await summary();
    expect(after.tiles.businessesWarned - before.tiles.businessesWarned).toBe(1);
    expect(after.tiles.businessesIncomplete - before.tiles.businessesIncomplete).toBe(-1);
    expect(after.tiles.businessesActive - before.tiles.businessesActive).toBe(-1);
    expect(after.tiles.businessesIncomplete).toBeLessThanOrEqual(after.tiles.businessesActive);
    await db.query(`UPDATE business SET status = 'active', status_reason = NULL WHERE id = $1`, [
      tills[3]!.businessId,
    ]);
  });

  it("counts the accounts whose card was declined, with the first and its next try (spec 039)", async () => {
    const before = await summary();
    const beforeBadges = await badges();
    const team = await seedTeam(ctx, db, "resumen-tarjeta");
    await db.query(`UPDATE workspace SET name = 'AAA Resumen Tarjeta' WHERE id = $1`, [
      team.workspaceId,
    ]);
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO plan_charge (workspace_id, month, currency, total_cents, status,
         first_attempt_on, next_attempt_on)
       VALUES ($1, '2026-01', 'USD', 823, 'declined', '2026-01-01', '2031-01-04') RETURNING id`,
      [team.workspaceId],
    );
    await db.query(
      `INSERT INTO plan_charge_attempt (charge_id, number, cause, order_number, result,
         previous_status, confirmed_at)
       VALUES ($1, 1, 'scheduled', $2, 'declined', 'scheduled', now())`,
      [rows[0]!.id, `GD-TEST-${rows[0]!.id}`],
    );
    const after = await summary();
    expect(after.pending.cardFailed.count - before.pending.cardFailed.count).toBe(1);
    expect(after.pending.cardFailed.first).toEqual({
      workspaceId: team.workspaceId,
      name: "AAA Resumen Tarjeta",
      nextAttemptOn: "2031-01-04",
    });
    expect(after.tiles.hostAccounts - before.tiles.hostAccounts).toBe(1);
    expect((await badges()).accounts - beforeBadges.accounts).toBe(1);
  });

  it("counts what waits for staff now, whatever the month", async () => {
    const before = await summary(`?month=${MONTH}`);
    const beforeBadges = await badges();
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
    // Spec 039 review: still sent past its due day, before the hourly tick marks it, it is
    // overdue all the same; a shop Guidesk pays never is.
    await db.query(
      `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc,
         commission_crc, credits_crc, total_crc, invoice_reference, status, due_on, issued_at)
       VALUES ($1, '2021-12', 1, 10000, 600, 0, 600, 'SIM-202112-033002', 'sent',
         '2022-01-10', '2022-01-01T08:00:00Z'),
              ($1, '2021-11', 1, 10000, 600, 0, 600, 'SIM-202111-033004', 'overdue',
         '2021-12-10', '2021-12-01T08:00:00Z'),
              ($2, '2021-12', 1, 10000, 600, 4000, -3400, 'SIM-202112-033003', 'sent',
         '2022-01-10', '2022-01-01T08:00:00Z')`,
      [b1!.businessId, b5!.businessId],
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
    expect(result.pending.overdue.count - before.pending.overdue.count).toBe(3);
    expect(result.pending.overdue.totalCrc - before.pending.overdue.totalCrc).toBe(2_000);
    // FR-109: two late months of one business name it once.
    expect(result.pending.overdue.businessCount - before.pending.overdue.businessCount).toBe(2);
    const named = result.pending.overdue.businesses;
    expect(new Set(named).size).toBe(named.length);
    // «Ver cobros» opens the oldest overdue month, where these statements are listed.
    expect(result.pending.overdue.month! <= "2021-11").toBe(true);
    expect(result.pending.notRegistering - before.pending.notRegistering).toBe(room ? 1 : 0);
    // Spec 039: what «Por atender» says under each count, and the menu's counts.
    expect(result.pending.invoices.away - before.pending.invoices.away).toBe(1);
    expect(result.pending.overdue.businesses).toHaveLength(
      Math.min(2, result.pending.overdue.businessCount),
    );
    expect(result.pending.latestWarning).not.toBeNull();
    expect(result.pending.oldestMissing).not.toBeNull();
    const after = await badges();
    expect(after.purchases - beforeBadges.purchases).toBe(3);
    // The menu counts Cobros' rows, one per late statement: b1's two months and b2's one.
    expect(after.collections - beforeBadges.collections).toBe(3);
    // The month's own figures did not move.
    expect(result.tiles).toEqual(before.tiles);

    // Spec 039: «Comercios» shows this month's live sales by business, and the detail its count.
    const { rows: sold } = await db.query<{ sales: number; purchases: number }>(
      `SELECT coalesce(sum(total_crc), 0)::int AS sales, count(*)::int AS purchases FROM purchase
        WHERE business_id = $1 AND cancelled_at IS NULL
          AND (device_time AT TIME ZONE 'America/Costa_Rica')::date
              >= date_trunc('month', now() AT TIME ZONE 'America/Costa_Rica')::date`,
      [b1!.businessId],
    );
    expect(sold[0]!.purchases).toBeGreaterThanOrEqual(1);
    const list = (await adminCall(ctx, staff.cookie, "GET", "/businesses")).json<BusinessList>();
    expect(list.items.find((item) => item.id === b1!.businessId)?.monthSalesCrc).toBe(
      sold[0]!.sales,
    );
    const shop = (
      await adminCall(ctx, staff.cookie, "GET", `/businesses/${b1!.businessId}`)
    ).json<BusinessDetail>();
    expect(shop.sales).toMatchObject({
      salesCrc: sold[0]!.sales,
      purchases: sold[0]!.purchases,
    });
    expect(shop.sales.commissionCrc).toBeGreaterThan(0);
  });
});
