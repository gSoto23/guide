import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  ProviderInvoiceUpload,
  ProviderPurchaseView,
  ProviderStatement,
  ProviderStatementMonths,
  ProviderValidationView,
} from "@guidesk/contracts";
import type { LocalObjectStorage } from "@guidesk/integrations";
import { OBJECT_STORAGE } from "../../src/uploads/storage.provider.js";
import { insertBusiness, insertZone, liveCode } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { insertStay, seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { addAccess, providerCall, queryCounter } from "./provider-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 029 US6 (T051; FR-033 to FR-036, FR-043, SC-006, AC-SEC-002) and spec 031 US1 (T014): Estado
 * for the Dueño only, the running month from the month close's own rule and closed months from
 * their issued statements,
 * with the month's total to pay (each stored commission rounded half up, minus the shop's credits)
 * and, since spec 039 (the founder's mockups of 2026-12-21), how it comes out: each purchase's
 * commission, the rate and the credits, never the split between Guidesk and the host; months by
 * the phone's time in the business's time zone, and a fixed number of queries. No other provider
 * answer carries a commission, a credit or a rate
 * for either role (founder decision, 2026-12-10). Fictional houses and businesses in Bolivia, where
 * no other test file puts any.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house = "";
let cafeteria = "";
let tienda = "";
let pequena = "";
let grande = "";

const LA_PAZ = "America/La_Paz";
const SUCRE = { latitude: -19.0333, longitude: -65.2627 };
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);
const CONTACT = "estados@example.com";

function dayIn(timeZone: string, offset: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offset * 24 * 60 * 60 * 1000));
}

const thisMonth = () => dayIn(LA_PAZ, 0).slice(0, 7);

function previousMonth(month: string): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, "0")}`;
}

/** The last day of a month, `YYYY-MM-DD`. */
function lastDayOf(month: string): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
}

async function newCode(points = 0): Promise<string> {
  const stayId = await insertStay(db, team.workspaceId, house, {
    checkInDate: dayIn(LA_PAZ, -1),
    checkoutDate: dayIn(LA_PAZ, 3),
  });
  const code = (await liveCode(db, stayId))!;
  if (points > 0) {
    await db.query(
      `INSERT INTO points_entry (workspace_id, benefit_code_id, points, source)
       SELECT workspace_id, id, $2, 'purchase' FROM benefit_code WHERE code = $1`,
      [code, points],
    );
  }
  return code;
}

interface Access {
  accessId: string;
  cookie: string;
  businessId: string;
}

async function access(businessId: string, role: "owner" | "cashier", prefix: string) {
  const email = uniqueEmail(prefix);
  const accessId = await addAccess(db, businessId, email, role);
  return { accessId, cookie: await signIn(ctx, email), businessId } satisfies Access;
}

const call = (who: Access, method: "GET" | "POST" | "PATCH", path: string, payload?: unknown) =>
  providerCall(ctx, who.cookie, method, `/businesses/${who.businessId}${path}`, payload);

const AMOUNT_WORDS = ["commission", "credit", "cost", "share"];

/** A key that names a commission, a credit, a cost, a share or a rate (`…Bp`). */
function isAmountKey(key: string): boolean {
  const lower = key.toLowerCase();
  if (AMOUNT_WORDS.some((word) => lower.includes(word))) return true;
  // The guest's discount is the one rate the panel shows.
  return lower.endsWith("bp") && key !== "guestDiscountBp";
}

/** Keys that would split the commission between Guidesk and the host, or show a cost. */
function splitKeys(value: unknown, path = ""): string[] {
  if (Array.isArray(value))
    return value.flatMap((item, index) => splitKeys(item, `${path}[${index}]`));
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, item]) => [
    ...(/guidesk|host|share|cost/i.test(key) ? [`${path}.${key}`] : []),
    ...splitKeys(item, `${path}.${key}`),
  ]);
}

/** Every key in an answer that names a commission, a credit, a cost, a share or a rate. */
function amountKeys(value: unknown, path = ""): string[] {
  if (Array.isArray(value))
    return value.flatMap((item, index) => amountKeys(item, `${path}[${index}]`));
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, item]) => [
    ...(isAmountKey(key) ? [`${path}.${key}`] : []),
    ...amountKeys(item, `${path}.${key}`),
  ]);
}

async function validated(who: Access, code?: string): Promise<string> {
  const response = await call(who, "POST", "/validations", { code: code ?? (await newCode()) });
  expect(response.statusCode, response.body).toBe(201);
  return response.json<ProviderValidationView>().validationId;
}

/** A registered purchase of `totalCrc`, with its photo uploaded. */
async function purchased(who: Access, totalCrc: number): Promise<ProviderPurchaseView> {
  const validationId = await validated(who);
  const link = await call(who, "POST", "/invoice-photos", {
    validationId,
    contentType: "image/jpeg",
    size: JPEG.length,
  });
  const upload = link.json<ProviderInvoiceUpload>();
  const storage = ctx.app.get<LocalObjectStorage>(OBJECT_STORAGE);
  await storage.acceptUpload(upload.upload.fields, { contentType: "image/jpeg", bytes: JPEG });
  const response = await call(who, "POST", "/purchases", {
    validationId,
    sendId: randomUUID(),
    photoId: upload.photoId,
    totalCrc,
    ...SUCRE,
    accuracyM: 10,
    deviceTime: new Date().toISOString(),
  });
  expect(response.statusCode, response.body).toBe(201);
  return response.json<ProviderPurchaseView>();
}

/** `count` more purchases of ₡1 000 copied from one validation, straight in the database. */
async function bulkPurchases(who: Access, count: number): Promise<void> {
  const template = await validated(who);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO code_validation (business_id, business_access_id, benefit_code_id, workspace_id,
       code, result, offer_id)
     SELECT v.business_id, v.business_access_id, v.benefit_code_id, v.workspace_id, v.code,
       v.result, v.offer_id
     FROM code_validation v, generate_series(1, $2) WHERE v.id = $1
     RETURNING id`,
    [template, count],
  );
  const ids = rows.map((row) => row.id);
  await db.query(
    `INSERT INTO invoice_photo (id, business_id, validation_id, business_access_id, declared_type,
       declared_size, upload_key)
     SELECT x.photo_id, x.business_id, x.id, x.business_access_id, 'image/jpeg', 100,
       'uploads/' || x.business_id || '/' || x.photo_id
     FROM (SELECT gen_random_uuid() AS photo_id, v.* FROM code_validation v
           WHERE v.id = ANY($1::uuid[])) x`,
    [ids],
  );
  await db.query(
    `INSERT INTO purchase (business_id, validation_id, send_id, benefit_code_id, workspace_id, code,
       offer_id, guest_discount_bp, guidesk_commission_bp, host_commission_bp, total_crc,
       invoice_photo_id, latitude, longitude, accuracy_m, device_time, registered_by)
     SELECT v.business_id, v.id, gen_random_uuid(), v.benefit_code_id, v.workspace_id, v.code,
       v.offer_id, 1000, 500, 300, 1000, p.id, $2, $3, 10, now(), v.business_access_id
     FROM code_validation v JOIN invoice_photo p ON p.validation_id = v.id
     WHERE v.id = ANY($1::uuid[])`,
    [ids, SUCRE.latitude, SUCRE.longitude],
  );
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"), { PLAN_CONTACT_EMAIL: CONTACT });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "provestado");
  await insertZone(db, "sucre-029", "Sucre", "SUC", SUCRE, 15);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa Sucre Prueba', ARRAY['es'], 'ready', 'manual', 'BO', $2, $3, $4, $5)
     RETURNING id`,
    [team.workspaceId, LA_PAZ, SUCRE.latitude, SUCRE.longitude, team.owner.userId],
  );
  house = rows[0]!.id;
  const inSucre = { country: "BO", latitude: -19.03, longitude: -65.26 };
  cafeteria = await insertBusiness(db, { name: "Cafetería Sucre", ...inSucre });
  pequena = await insertBusiness(db, { name: "Salteñería Sucre", ...inSucre });
  grande = await insertBusiness(db, { name: "Mercado Sucre", ...inSucre });
  tienda = await insertBusiness(db, {
    name: "Tienda Sucre",
    category: "souvenirs",
    discountBp: null,
    ...inSucre,
  });
  await db.query(
    `INSERT INTO souvenir (shop_id, name, points, cost_crc, active) VALUES ($1, 'Chuspa', 40, 5000, true)`,
    [tienda],
  );
});

afterAll(async () => {
  delete process.env.PLAN_CONTACT_EMAIL;
  await ctx.app.close();
  await db.close();
});

describe("GET …/statement (FR-033, FR-035, SC-006)", () => {
  it("gives the Dueño the month's total to pay, with each commission rounded half up, and no cancellations", async () => {
    const dueno = await access(cafeteria, "owner", "dueno-estado");
    const caja = await access(cafeteria, "cashier", "caja-estado");
    // 5 % and 3 % of ₡18 750 are ₡937.5 and ₡562.5: ₡938 + ₡563.
    const halves = await purchased(caja, 18_750);
    const plain = await purchased(dueno, 10_000);
    const cancelled = await purchased(caja, 7_000);
    const cancel = await call(caja, "POST", `/purchases/${cancelled.purchaseId}/cancel`);
    expect(cancel.statusCode, cancel.body).toBe(200);

    const response = await call(dueno, "GET", "/statement");
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const body = response.json<ProviderStatement>();
    expect(body).toMatchObject({
      month: thisMonth(),
      current: true,
      issued: null,
      adjustments: [],
    });
    expect(
      body.purchases.map((line) => [line.purchaseId, line.totalCrc, line.commissionCrc]),
    ).toEqual([
      // Newest first (spec 039 FR-111).
      [plain.purchaseId, 10_000, 800],
      [halves.purchaseId, 18_750, 1_501],
    ]);
    expect(body.purchases.every((line) => line.code.length > 0 && line.hasPhoto)).toBe(true);
    expect(body.redemptions).toEqual([]);
    // Spec 039: ₡1 501 + ₡800 at the business's one rate, 8 %, never split in two.
    expect(body.totals).toEqual({
      count: 2,
      salesCrc: 28_750,
      commissionCrc: 2_301,
      commissionBp: 800,
      creditsCount: 0,
      creditsCrc: 0,
      reversalsCrc: 0,
      totalCrc: 2_301,
    });
    expect(splitKeys(body)).toEqual([]);
    expect(body.contactEmail).toBe(CONTACT);
    // A Caja never reaches an amount owed.
    expect((await call(caja, "GET", "/statement")).statusCode).toBe(404);
  });

  it("takes the shop's redemptions off the total, which can make it negative", async () => {
    const dueno = await access(tienda, "owner", "dueno-tienda-estado");
    const caja = await access(tienda, "cashier", "caja-tienda-estado");
    const validationId = await validated(caja, await newCode(100));
    const catalog = await call(caja, "GET", `/souvenirs?validationId=${validationId}`);
    expect(catalog.statusCode, catalog.body).toBe(200);
    expect(amountKeys(catalog.json())).toEqual([]);
    const { rows } = await db.query<{ id: string }>(`SELECT id FROM souvenir WHERE shop_id = $1`, [
      tienda,
    ]);
    const redeemed = await call(caja, "POST", "/redemptions", {
      validationId,
      souvenirIds: [rows[0]!.id],
    });
    expect(redeemed.statusCode, redeemed.body).toBe(201);
    // The Caja who redeemed reads no amount Guidesk pays for it.
    expect(amountKeys(redeemed.json())).toEqual([]);
    const body = (await call(dueno, "GET", "/statement")).json<ProviderStatement>();
    expect(body.redemptions).toEqual([expect.objectContaining({ points: 40 })]);
    // Spec 039: «Souvenirs entregados · 1», ₡5 000 off; no rate without a purchase.
    expect(body.totals).toEqual({
      count: 0,
      salesCrc: 0,
      commissionCrc: 0,
      commissionBp: null,
      creditsCount: 1,
      creditsCrc: 5_000,
      reversalsCrc: 0,
      totalCrc: -5_000,
    });
    expect(splitKeys(body)).toEqual([]);
  });

  it("gives back the credit of a redemption Guidesk reversed, without an amount (spec 033b FR-018)", async () => {
    const shop = await insertBusiness(db, {
      name: "Tienda Revertida Sucre",
      category: "souvenirs",
      discountBp: null,
      country: "BO",
      latitude: -19.03,
      longitude: -65.26,
    });
    await db.query(
      `INSERT INTO souvenir (shop_id, name, points, cost_crc, active) VALUES ($1, 'Aguayo', 30, 4000, true)`,
      [shop],
    );
    const dueno = await access(shop, "owner", "dueno-revertida");
    const caja = await access(shop, "cashier", "caja-revertida");
    const redeem = async () => {
      const validationId = await validated(caja, await newCode(100));
      const { rows } = await db.query<{ id: string }>(
        `SELECT id FROM souvenir WHERE shop_id = $1`,
        [shop],
      );
      const redeemed = await call(caja, "POST", "/redemptions", {
        validationId,
        souvenirIds: [rows[0]!.id],
      });
      expect(redeemed.statusCode, redeemed.body).toBe(201);
      const { rows: made } = await db.query<{ id: string }>(
        `SELECT id FROM redemption WHERE validation_id = $1`,
        [validationId],
      );
      return made[0]!.id;
    };
    const reverse = (redemptionId: string) =>
      db.query(`INSERT INTO redemption_reversal (redemption_id, reason) VALUES ($1, 'Prueba')`, [
        redemptionId,
      ]);

    // Reversed before any statement credited it: the running month shows neither.
    const open = await redeem();
    await reverse(open);
    let current = (await call(dueno, "GET", "/statement")).json<ProviderStatement>();
    expect(current.redemptions).toEqual([]);
    expect(current.reversals).toEqual([]);
    expect(current.totals.totalCrc).toBe(0);

    // Credited on last month's statement, then reversed: this month gives it back.
    const past = previousMonth(thisMonth());
    const credited = await redeem();
    await db.query(`UPDATE redemption SET created_at = $2::timestamptz WHERE id = $1`, [
      credited,
      `${past}-15T12:00:00-04:00`,
    ]);
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc,
         commission_crc, credits_crc, total_crc, invoice_reference, status, due_on, issued_at)
       VALUES ($1, $2, 0, 0, 0, 4000, -4000, $3, 'sent', $4, now())
       RETURNING id`,
      [shop, past, `SIM-${past.replace("-", "")}-000951`, `${thisMonth()}-10`],
    );
    await db.query(
      `INSERT INTO business_statement_line (statement_id, kind, amount_crc, redemption_id)
       VALUES ($1, 'credit', 4000, $2)`,
      [rows[0]!.id, credited],
    );
    await reverse(credited);
    current = (await call(dueno, "GET", "/statement")).json<ProviderStatement>();
    expect(current.reversals).toEqual([
      { redemptionId: credited, createdAt: expect.any(String), points: 30, madeMonth: past },
    ]);
    expect(current.totals.totalCrc).toBe(4_000);
    // Spec 039: the credit given back has its own figure, apart from the commission.
    expect(current.totals).toMatchObject({ commissionCrc: 0, creditsCrc: 0, reversalsCrc: 4_000 });
    expect(splitKeys(current)).toEqual([]);
    const closed = (await call(dueno, "GET", `/statement?month=${past}`)).json<ProviderStatement>();
    expect(closed.redemptions).toEqual([expect.objectContaining({ redemptionId: credited })]);
    expect(closed.reversals).toEqual([]);
    expect(closed.totals).toMatchObject({ creditsCount: 1, creditsCrc: 4_000, totalCrc: -4_000 });
  });

  it("bills an unclosed earlier purchase as late, by its phone time in the business's zone; closed months are issued statements", async () => {
    const dueno = await access(pequena, "owner", "dueno-meses");
    const caja = await access(pequena, "cashier", "caja-meses");
    const late = await purchased(caja, 20_000);
    const now = await purchased(caja, 10_000);
    const past = previousMonth(thisMonth());
    // 23:58 on the last day of last month in La Paz (UTC−4) is already the 1st in UTC.
    await db.query(`UPDATE purchase SET device_time = $2::timestamptz WHERE id = $1`, [
      late.purchaseId,
      `${lastDayOf(past)}T23:58:00-04:00`,
    ]);

    // Spec 031 FR-003: last month has no statement, so the running month bills it as late.
    let current = (await call(dueno, "GET", "/statement")).json<ProviderStatement>();
    expect(current.purchases.map((line) => line.purchaseId)).toEqual([now.purchaseId]);
    expect(current.adjustments).toEqual([
      expect.objectContaining({
        purchaseId: late.purchaseId,
        madeMonth: past,
        note: "late",
        cancelled: false,
      }),
    ]);
    expect(current.totals).toMatchObject({
      count: 2,
      salesCrc: 30_000,
      commissionCrc: 2_400,
      commissionBp: 800,
      totalCrc: 2_400,
    });
    // A closed month without a statement has nothing to show.
    expect((await call(dueno, "GET", `/statement?month=${past}`)).statusCode).toBe(404);

    // The month close issued last month's statement with the purchase (the worker's job).
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc,
         commission_crc, credits_crc, total_crc, invoice_reference, status, due_on, issued_at,
         paid_on, paid_method)
       VALUES ($1, $2, 1, 20000, 1600, 0, 1600, $3, 'paid', $4, now(), $4, 'sinpe_movil')
       RETURNING id`,
      [pequena, past, `SIM-${past.replace("-", "")}-000901`, `${thisMonth()}-10`],
    );
    await db.query(
      `INSERT INTO business_statement_line (statement_id, kind, amount_crc, purchase_id)
       VALUES ($1, 'purchase', 1600, $2)`,
      [rows[0]!.id, late.purchaseId],
    );
    const before = await call(dueno, "GET", `/statement?month=${past}`);
    expect(before.statusCode, before.body).toBe(200);
    expect(before.json<ProviderStatement>()).toMatchObject({
      month: past,
      current: false,
      purchases: [
        expect.objectContaining({
          purchaseId: late.purchaseId,
          totalCrc: 20_000,
          commissionCrc: 1_600,
          hasPhoto: true,
        }),
      ],
      adjustments: [],
      totals: {
        count: 1,
        salesCrc: 20_000,
        commissionCrc: 1_600,
        commissionBp: 800,
        creditsCount: 0,
        creditsCrc: 0,
        reversalsCrc: 0,
        totalCrc: 1_600,
      },
      issued: {
        status: "paid",
        paidOn: `${thisMonth()}-10`,
        paidMethod: "sinpe_movil",
        invoiceReference: `SIM-${past.replace("-", "")}-000901`,
      },
    });
    current = (await call(dueno, "GET", "/statement")).json<ProviderStatement>();
    expect(current.adjustments).toEqual([]);

    // A correction after the close is billed on the running month, as a correction.
    await db.query(`UPDATE purchase SET total_crc = 10000, corrected_at = now() WHERE id = $1`, [
      late.purchaseId,
    ]);
    current = (await call(dueno, "GET", "/statement")).json<ProviderStatement>();
    expect(current.adjustments).toEqual([
      expect.objectContaining({ purchaseId: late.purchaseId, madeMonth: past, note: "correction" }),
    ]);
    // ₡800 for this month's purchase, ₡800 back for the correction.
    expect(current.totals).toMatchObject({
      count: 1,
      salesCrc: 10_000,
      commissionCrc: 0,
      totalCrc: 0,
    });
    expect(current.adjustments[0]!.commissionCrc).toBe(-800);
    expect(splitKeys(current)).toEqual([]);

    const months = await call(dueno, "GET", "/statement/months");
    expect(months.statusCode, months.body).toBe(200);
    expect(months.headers["cache-control"]).toBe("no-store");
    // «Meses anteriores»: issued statements only; the running month is the Estado itself.
    expect(months.json<ProviderStatementMonths>().statements).toEqual([
      {
        month: past,
        purchasesCount: 1,
        totalCrc: 1_600,
        status: "paid",
        dueOn: `${thisMonth()}-10`,
        paidOn: `${thisMonth()}-10`,
        paidMethod: "sinpe_movil",
        invoiceReference: `SIM-${past.replace("-", "")}-000901`,
      },
    ]);

    // Spec 039 review: a statement still sent after its due day reads overdue, as staff see it,
    // before the hourly tick marks it.
    const older = previousMonth(past);
    await db.query(
      `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc,
         commission_crc, credits_crc, total_crc, invoice_reference, status, due_on, issued_at)
       VALUES ($1, $2, 1, 10000, 800, 0, 800, $3, 'sent', $4, now())`,
      [pequena, older, `SIM-${older.replace("-", "")}-000902`, `${past}-10`],
    );
    expect(
      (await call(dueno, "GET", "/statement/months"))
        .json<ProviderStatementMonths>()
        .statements.find((statement) => statement.month === older),
    ).toMatchObject({ status: "overdue", dueOn: `${past}-10` });
    expect(
      (await call(dueno, "GET", `/statement?month=${older}`)).json<ProviderStatement>().issued,
    ).toMatchObject({ status: "overdue" });

    // AC-SEC-002 and the founder's decision of 2026-12-10: a Caja reaches no Estado at all.
    expect((await call(caja, "GET", `/statement?month=${past}`)).statusCode).toBe(404);
    expect((await call(caja, "GET", "/statement/months")).statusCode).toBe(404);
    expect((await call(caja, "GET", `/statement?month=${thisMonth()}`)).statusCode).toBe(404);
    // Nobody reads a month that has not started.
    const future = await call(dueno, "GET", "/statement?month=2999-01");
    expect(future.statusCode).toBe(404);
  });

  it("reads a month in the same number of queries for 5 and for 500 purchases", async () => {
    const small = await access(pequena, "owner", "dueno-consultas-5");
    const big = await access(grande, "owner", "dueno-consultas-500");
    // The Salteñería has one purchase this month from the test above: four more make five.
    await bulkPurchases(small, 4);
    await bulkPurchases(big, 500);
    const count = queryCounter(ctx);
    const baseline = await count(() =>
      call(small, "GET", `/validations/00000000-0000-4000-8000-000000000000`),
    );
    let lines = 0;
    const forFive = await count(async () => {
      const response = await call(small, "GET", "/statement");
      expect(response.statusCode, response.body).toBe(200);
      expect(response.json<ProviderStatement>().purchases).toHaveLength(5);
    });
    const forFiveHundred = await count(async () => {
      const response = await call(big, "GET", "/statement");
      expect(response.statusCode, response.body).toBe(200);
      lines = response.json<ProviderStatement>().purchases.length;
    });
    expect(lines).toBe(500);
    expect(forFive - (baseline - 1)).toBeLessThanOrEqual(4);
    expect(forFiveHundred - (baseline - 1)).toBeLessThanOrEqual(4);
    expect(forFiveHundred).toBe(forFive);

    // With 30 issued statements, «Meses anteriores» lists the newest 24 (contract).
    await db.query(
      `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc,
         commission_crc, credits_crc, total_crc, invoice_reference, status, due_on, issued_at)
       SELECT $1, to_char(date_trunc('month', now()) - make_interval(months => k), 'YYYY-MM'),
         1, 1000, 80, 0, 80, 'SIM-000000-' || lpad(k::text, 6, '0'), 'sent', current_date, now()
       FROM generate_series(1, 30) k`,
      [grande],
    );
    const months = (await call(big, "GET", "/statement/months")).json<ProviderStatementMonths>();
    expect(months.statements).toHaveLength(24);
    expect(months.statements[0]!.month).toBe(previousMonth(thisMonth()));
    expect(months.statements.map((item) => item.month)).not.toContain(thisMonth());
  });
});

describe("commission visibility (founder decisions, 2026-12-10 and 2026-12-21; spec 039)", () => {
  it("sends no commission, credit or rate outside Estado, for the Dueño or the Caja", async () => {
    const dueno = await access(cafeteria, "owner", "dueno-sin-comision");
    const caja = await access(cafeteria, "cashier", "caja-sin-comision");
    for (const who of [dueno, caja]) {
      const bought = await purchased(who, 12_000);
      const answers = {
        me: await providerCall(ctx, who.cookie, "GET", "/me"),
        business: await call(who, "GET", ""),
        validation: await call(who, "GET", `/validations/${bought.validationId}`),
        purchases: await call(who, "GET", "/purchases"),
        corrected: await call(who, "PATCH", `/purchases/${bought.purchaseId}`, {
          totalCrc: 12_500,
        }),
      };
      for (const [name, response] of Object.entries(answers)) {
        expect(response.statusCode, `${name}: ${response.body}`).toBe(200);
        expect(amountKeys(response.json()), name).toEqual([]);
      }
      expect(amountKeys(bought)).toEqual([]);
      // The guest's discount stays: it is what the cashier applies.
      const offer = answers.validation.json<ProviderValidationView>().offer;
      expect(Object.keys(offer ?? {}).sort()).toEqual([
        "conditionEn",
        "conditionEs",
        "guestDiscountBp",
      ]);
    }
    // Spec 039 (founder, 2026-12-21): Estado, the Dueño's only, says how the total comes out, with
    // the rate and each purchase's commission, never split in two: no key names Guidesk's or the
    // host's part, and no value is either part. The offer is 5 % for Guidesk and 3 % for the host,
    // so ₡12 500 bills ₡1 000, and neither ₡625 nor ₡375 is sent.
    const estado = await call(dueno, "GET", "/statement");
    expect(estado.statusCode, estado.body).toBe(200);
    const statement = estado.json<ProviderStatement>();
    expect(statement.totals.commissionBp).toBe(800);
    const mine = statement.purchases.filter((row) => row.totalCrc === 12_500);
    expect(mine.length).toBeGreaterThan(0);
    for (const row of mine) expect(row.commissionCrc).toBe(1_000);
    expect(splitKeys(statement)).toEqual([]);
    const numbers = (value: unknown): number[] =>
      Array.isArray(value)
        ? value.flatMap(numbers)
        : value !== null && typeof value === "object"
          ? Object.values(value).flatMap(numbers)
          : typeof value === "number"
            ? [value]
            : [];
    expect(numbers(statement)).not.toContain(625);
    expect(numbers(statement)).not.toContain(375);
    expect(numbers(statement)).not.toContain(500);
    expect(numbers(statement)).not.toContain(300);
    expect((await call(caja, "GET", "/statement")).statusCode).toBe(404);
    expect((await call(caja, "GET", "/statement/months")).statusCode).toBe(404);
  });
});
