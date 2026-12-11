import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { EarningRow, HostEarnings } from "@guidesk/contracts";
import { costaRicaDate, nextMonthOf, payableDay, payoutDateOn } from "@guidesk/domain";
import { staffAccount } from "./admin-helpers.js";
import { insertBusiness, insertZone } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { api, newOwner } from "./invitation-helpers.js";
import { insertPurchase, type PurchasePlace } from "./money-helpers.js";
import { queryCounter } from "./provider-helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 031 US3 (T024; FR-018 to FR-024): «Ganancias» for a workspace's owners and admins. Each
 * purchase credits the host's share, corrections and cancellations add up, a share waits for the
 * business's statement and is then dated for the first payout 45 Costa Rica business days later,
 * a total under ₡5,000 passes to the next payout, and paid payouts count in the year. Fictional
 * houses and businesses in Belize, where no other test file puts any; dates are relative to today,
 * and the expected payout dates come from the domain rules tested on their own.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let place: PurchasePlace;

const BELMOPAN = { latitude: 17.251, longitude: -88.759 };
const TIME_ZONE = "America/Belize";

async function aHouse(workspaceId: string, createdBy: string): Promise<PurchasePlace> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa Belmopan Prueba', ARRAY['es'], 'ready', 'manual', 'BZ', $2, $3, $4, $5)
     RETURNING id`,
    [workspaceId, TIME_ZONE, BELMOPAN.latitude, BELMOPAN.longitude, createdBy],
  );
  return { workspaceId, propertyId: rows[0]!.id, timeZone: TIME_ZONE, ...BELMOPAN };
}

async function userIdOf(email: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(`SELECT id FROM "user" WHERE email = $1`, [
    email,
  ]);
  return rows[0]!.id;
}

const aBusiness = (name: string) => insertBusiness(db, { name, country: "BZ", ...BELMOPAN });

/** Noon in Costa Rica, `days` ago. */
function daysAgo(days: number): Date {
  const date = new Date(Date.now() - days * 86_400_000);
  return new Date(`${costaRicaDate(date)}T12:00:00-06:00`);
}

/** The month's statement of a business with these purchases on it, as the close issues it. */
async function aStatement(
  businessId: string,
  month: string,
  purchaseIds: string[],
  status: "sent" | "paid",
): Promise<string> {
  const paid = status === "paid";
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc,
       commission_crc, credits_crc, total_crc, invoice_reference, status, due_on, issued_at,
       paid_on, paid_method)
     VALUES ($1, $2, 1, 20000, 1000, 0, 1000, $3, $4, $5::date, now(), $6, $7)
     RETURNING id`,
    [
      businessId,
      month,
      `SIM-${month.replace("-", "")}-${String(Math.floor(Math.random() * 1e6)).padStart(6, "0")}`,
      status,
      `${nextMonthOf(month)}-10`,
      paid ? costaRicaDate(new Date()) : null,
      paid ? "transfer" : null,
    ],
  );
  await db.query(
    `INSERT INTO business_statement_line (statement_id, kind, purchase_id, amount_crc)
     SELECT $1, 'purchase', id, 1000 FROM unnest($2::uuid[]) AS id`,
    [rows[0]!.id, purchaseIds],
  );
  return rows[0]!.id;
}

async function earnings(cookie: string, workspaceId: string, month?: string) {
  return api(
    ctx,
    "GET",
    `/api/v1/workspaces/${workspaceId}/earnings${month ? `?month=${month}` : ""}`,
    cookie,
  );
}

async function rowOf(workspaceId: string, purchaseId: string, month?: string) {
  const response = await earnings(team.owner.cookie, workspaceId, month);
  expect(response.statusCode, response.body).toBe(200);
  return response.json<HostEarnings>().rows.find((row) => row.purchaseId === purchaseId);
}

/** The payout a settled share is dated for: 45 business days on, or the next payout if passed. */
function expectedPayout(madeAt: Date): string {
  const due = payoutDateOn(payableDay(costaRicaDate(madeAt)));
  const floor = payoutDateOn(costaRicaDate(new Date()));
  return due < floor ? floor : due;
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "ganancias");
  await insertZone(db, "belmopan-031", "Belmopan", "BMP", BELMOPAN, 15);
  place = await aHouse(team.workspaceId, team.owner.userId);
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("GET /v1/workspaces/:id/earnings (FR-018, FR-023)", () => {
  it("credits the share with its house and business; corrections and cancellations add up", async () => {
    const soda = await aBusiness("Soda Belmopan Ganancias");
    const purchaseId = await insertPurchase(db, place, soda);
    const row = await rowOf(team.workspaceId, purchaseId);
    expect(row).toMatchObject<Partial<EarningRow>>({
      property: { id: place.propertyId, name: "Casa Belmopan Prueba" },
      business: { id: soda, name: "Soda Belmopan Ganancias" },
      purchaseCrc: 20_000,
      shareCrc: 600,
      status: "waiting",
      payoutOn: null,
      paidOn: null,
    });

    await db.query(`UPDATE purchase SET total_crc = 30000, corrected_at = now() WHERE id = $1`, [
      purchaseId,
    ]);
    expect((await rowOf(team.workspaceId, purchaseId))?.shareCrc).toBe(900);

    await db.query(`UPDATE purchase SET cancelled_at = now() WHERE id = $1`, [purchaseId]);
    expect(await rowOf(team.workspaceId, purchaseId)).toBeUndefined();
    const { rows } = await db.query<{ amount_crc: number; source: string }>(
      `SELECT amount_crc, source FROM host_earning WHERE purchase_id = $1 ORDER BY created_at`,
      [purchaseId],
    );
    expect(rows.map((entry) => [entry.source, entry.amount_crc])).toEqual([
      ["purchase", 600],
      ["correction", 300],
      ["correction", -900],
    ]);
  });

  it("waits for the business's statement, then dates the share 45 business days on", async () => {
    const cafe = await aBusiness("Café Belmopan Estado");
    const madeAt = daysAgo(40);
    const month = costaRicaDate(madeAt).slice(0, 7);
    const purchaseId = await insertPurchase(db, place, cafe, { totalCrc: 200_000, madeAt });
    expect(await rowOf(team.workspaceId, purchaseId, month)).toMatchObject({
      shareCrc: 6_000,
      status: "waiting",
    });

    const statementId = await aStatement(cafe, month, [purchaseId], "sent");
    expect((await rowOf(team.workspaceId, purchaseId, month))?.status).toBe("waiting");

    await db.query(
      `UPDATE business_statement SET status = 'paid', paid_on = $2, paid_method = 'sinpe_movil'
       WHERE id = $1`,
      [statementId, costaRicaDate(new Date())],
    );
    expect(await rowOf(team.workspaceId, purchaseId, month)).toMatchObject({
      status: "scheduled",
      payoutOn: expectedPayout(madeAt),
    });
  });

  it("credits nothing for an offer that gives the host 0 %", async () => {
    const tour = await insertBusiness(db, {
      name: "Tour Belmopan Sin Parte",
      country: "BZ",
      ...BELMOPAN,
      discountBp: null,
    });
    await db.query(
      `INSERT INTO business_offer (business_id, guest_discount_bp, guidesk_commission_bp,
         host_commission_bp, condition_es, valid_from)
       VALUES ($1, 1000, 500, 0, 'En el tour', now() - interval '1 day')`,
      [tour],
    );
    const purchaseId = await insertPurchase(db, place, tour);
    expect(await rowOf(team.workspaceId, purchaseId)).toBeUndefined();
    const { rows } = await db.query(`SELECT 1 FROM host_earning WHERE purchase_id = $1`, [
      purchaseId,
    ]);
    expect(rows).toHaveLength(0);
  });

  it("passes a total under ₡5,000 to the next payout, and counts paid payouts in the year", async () => {
    const solo = await newOwner(ctx, "ganancias-solo");
    const soloUser = await userIdOf(solo.email);
    const house = await aHouse(solo.workspaceId, soloUser);
    const bar = await aBusiness("Bar Belmopan Poco");
    const madeAt = daysAgo(120);
    const month = costaRicaDate(madeAt).slice(0, 7);
    const purchaseId = await insertPurchase(db, house, bar, { madeAt });
    await aStatement(bar, month, [purchaseId], "paid");

    let body = (await earnings(solo.cookie, solo.workspaceId, month)).json<HostEarnings>();
    expect(body.rows.map((row) => [row.shareCrc, row.status])).toEqual([[600, "rolls_over"]]);
    expect(body.tiles).toMatchObject({
      generatedCrc: 600,
      generatedCount: 1,
      next: { amountCrc: 600, rollsOver: true, payoutOn: expectedPayout(madeAt) },
      paidThisYearCrc: 0,
      paidThisYearCount: 0,
    });
    expect(body.unpaidCrc).toBe(600);
    expect(body.details).toBeNull();

    // Staff paid it with an earlier payout (as if the total had reached ₡5,000 then).
    const paidOn = costaRicaDate(new Date());
    await db.query(
      `WITH b AS (
         INSERT INTO payout_batch (payout_on, created_by, status, export_count, closed_at)
         VALUES ($3::date, $2, 'closed', 1, now()) RETURNING id
       ), p AS (
         INSERT INTO payout (batch_id, workspace_id, amount_crc, status, details_hint, paid_on,
           paid_by)
         SELECT b.id, $1, 600, 'paid', 'SINPE Móvil ···· 5634', $3::date, $2 FROM b RETURNING id
       )
       INSERT INTO payout_line (payout_id, host_earning_id, amount_crc)
       SELECT p.id, e.id, e.amount_crc FROM p, host_earning e WHERE e.purchase_id = $4`,
      [solo.workspaceId, soloUser, paidOn, purchaseId],
    );
    body = (await earnings(solo.cookie, solo.workspaceId, month)).json<HostEarnings>();
    expect(body.rows.map((row) => [row.status, row.paidOn])).toEqual([["paid", paidOn]]);
    expect(body.tiles).toMatchObject({
      next: null,
      paidThisYearCrc: 600,
      paidThisYearCount: 1,
    });
    expect(body.unpaidCrc).toBe(0);
  });
});

describe("who may read earnings (FR-024, contracts role matrix)", () => {
  it("answers owners and admins; invitados 403; everyone else 404; signed out 401", async () => {
    const owner = await earnings(team.owner.cookie, team.workspaceId);
    expect(owner.statusCode).toBe(200);
    expect(owner.headers["cache-control"]).toBe("no-store");
    expect((await earnings(team.admin.cookie, team.workspaceId)).statusCode).toBe(200);
    expect((await earnings(team.agent.cookie, team.workspaceId)).statusCode).toBe(403);

    const other = await newOwner(ctx, "ganancias-otra");
    expect((await earnings(other.cookie, team.workspaceId)).statusCode).toBe(404);

    const shop = await aBusiness("Tienda Belmopan Roles");
    const businessOwner = uniqueEmail("dueno-ganancias");
    const cashier = uniqueEmail("caja-ganancias");
    await db.query(
      `INSERT INTO business_access (business_id, email, role)
       VALUES ($1, $2, 'owner'), ($1, $3, 'cashier')`,
      [shop, businessOwner, cashier],
    );
    for (const email of [businessOwner, cashier]) {
      const cookie = await signIn(ctx, email);
      expect((await earnings(cookie, team.workspaceId)).statusCode).toBe(404);
    }
    const staff = await staffAccount(ctx, db, { passkey: true });
    expect((await earnings(staff.cookie, team.workspaceId)).statusCode).toBe(404);
    expect((await earnings("", team.workspaceId)).statusCode).toBe(401);
    expect((await earnings(team.owner.cookie, team.workspaceId, "2026-13")).statusCode).toBe(422);
  });
});

describe("query budget (plan: ≤ 4 queries for 2 000 entries)", () => {
  it("reads a month with 2 000 purchases in at most 4 queries", async () => {
    const solo = await newOwner(ctx, "ganancias-muchas");
    const house = await aHouse(solo.workspaceId, await userIdOf(solo.email));
    const shop = await aBusiness("Mercado Belmopan Muchas");
    const first = await insertPurchase(db, house, shop);
    // Copies of the purchase on other validations, each with its own photo.
    await db.query(
      `WITH v AS (
         INSERT INTO code_validation (business_id, business_access_id, benefit_code_id,
           workspace_id, code, result, offer_id)
         SELECT c.business_id, c.business_access_id, c.benefit_code_id, c.workspace_id, c.code,
           c.result, c.offer_id
         FROM purchase p JOIN code_validation c ON c.id = p.validation_id,
           generate_series(1, 1999)
         WHERE p.id = $1
         RETURNING id, business_access_id
       ), ph AS (
         INSERT INTO invoice_photo (id, business_id, validation_id, business_access_id,
           declared_type, declared_size, upload_key)
         SELECT gen_random_uuid(), $2::uuid, v.id, v.business_access_id, 'image/jpeg', 100,
           'uploads/' || $2 || '/' || gen_random_uuid()
         FROM v
         RETURNING id, validation_id
       )
       INSERT INTO purchase (business_id, validation_id, send_id, benefit_code_id, workspace_id,
         code, offer_id, guest_discount_bp, guidesk_commission_bp, host_commission_bp, total_crc,
         invoice_photo_id, latitude, longitude, accuracy_m, device_time, registered_by)
       SELECT p.business_id, ph.validation_id, gen_random_uuid(), p.benefit_code_id, p.workspace_id,
         p.code, p.offer_id, 1000, 500, 300, 20000, ph.id, p.latitude, p.longitude,
         p.accuracy_m, now(), p.registered_by
       FROM ph, purchase p WHERE p.id = $1`,
      [first, shop],
    );
    const count = queryCounter(ctx);
    // The sign-in and membership checks alone: an invalid month stops before the service.
    const baseline = await count(async () => {
      expect((await earnings(solo.cookie, solo.workspaceId, "2026-13")).statusCode).toBe(422);
    });
    const reading = await count(async () => {
      const response = await earnings(solo.cookie, solo.workspaceId);
      expect(response.statusCode, response.body).toBe(200);
      const body = response.json<HostEarnings>();
      expect(body.rows).toHaveLength(500);
      expect(body.tiles).toMatchObject({ generatedCount: 2_000, generatedCrc: 1_200_000 });
    });
    expect(reading - baseline).toBeLessThanOrEqual(4);
  });
});
