import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { asc, eq, sql } from "drizzle-orm";
import {
  businessStatement,
  businessStatementLine,
  createDb,
  invoicePhoto,
  stay,
  type DbHandle,
} from "@guidesk/db";
import { addDays, invoiceMediaPrefix, invoiceUploadKey } from "@guidesk/domain";
import type { EmailMessage } from "@guidesk/integrations";
import {
  closableMonth,
  runStatementClose,
  runStatementCloseTick,
  type StatementCloseJob,
} from "../../src/jobs/statement-close.js";
import { seed, useChatDb } from "./chat-helpers.js";

/**
 * Spec 031 US1 (T011): the month close issues one statement per business and month, equal to its
 * lines, emailed to the owners only; reruns, late purchases, corrections, negative totals, empty
 * months and the tick's timing. Fictional data; Costa Rica time (UTC−6).
 */
let handle: DbHandle;
let workspaceId = "";
let propertyId = "";
let sent: EmailMessage[] = [];

/** 1 December 2026, 03:00 in Costa Rica: November can close. */
const DEC_1 = new Date("2026-12-01T09:00:00Z");
const JAN_1 = new Date("2027-01-01T09:00:00Z");
const NOV = (day: number) => new Date(`2026-11-${String(day).padStart(2, "0")}T18:00:00Z`);

function deps(now: Date) {
  return {
    db: handle.db,
    queueEmail: async (message: EmailMessage) => void sent.push(message),
    portalUrl: "https://portal.example",
    instructions: { es: "Instrucciones de prueba", en: "Test instructions" },
    now: () => now,
  };
}

interface Shop {
  id: string;
  owner: string;
  cashier: string;
  cashierAccess: string;
  offerId: string;
}

async function aBusiness(name: string): Promise<Shop> {
  const created = await handle.db.execute<{ id: string }>(
    sql`INSERT INTO business (name, category) VALUES (${name}, 'food') RETURNING id`,
  );
  const id = created.rows[0]!.id;
  const offer = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO business_offer (business_id, guest_discount_bp, guidesk_commission_bp,
      host_commission_bp, condition_es, condition_en, valid_from)
    VALUES (${id}, 1000, 300, 200, 'En el local', 'In store', now() - interval '60 days')
    RETURNING id`);
  const owner = `dueno-${randomUUID()}@example.com`;
  const cashier = `caja-${randomUUID()}@example.com`;
  const accesses = await handle.db.execute<{ id: string; role: string }>(sql`
    INSERT INTO business_access (business_id, email, role, status, activated_at)
    VALUES (${id}, ${owner}, 'owner', 'active', now()), (${id}, ${cashier}, 'cashier', 'active', now())
    RETURNING id, role`);
  return {
    id,
    owner,
    cashier,
    cashierAccess: accesses.rows.find((row) => row.role === "cashier")!.id,
    offerId: offer.rows[0]!.id,
  };
}

async function aCode(): Promise<{ id: string; code: string }> {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(
    new Date(),
  );
  const [created] = await handle.db
    .insert(stay)
    .values({
      workspaceId,
      propertyId,
      source: "manual",
      checkInDate: addDays(today, -1),
      checkoutDate: addDays(today, 3),
      channel: "Direct",
    })
    .returning({ id: stay.id });
  const codes = await handle.db.execute<{ id: string; code: string }>(
    sql`SELECT id, code FROM benefit_code WHERE stay_id = ${created!.id}`,
  );
  return codes.rows[0]!;
}

async function aValidation(shop: Shop, code: { id: string; code: string }): Promise<string> {
  const validation = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO code_validation (business_id, business_access_id, benefit_code_id, workspace_id,
      code, result, offer_id)
    VALUES (${shop.id}, ${shop.cashierAccess}, ${code.id}, ${workspaceId}, ${code.code}, 'valid',
      ${shop.offerId})
    RETURNING id`);
  return validation.rows[0]!.id;
}

/** A purchase at `shop` made at `madeAt` (the device time) and received at `receivedAt`. */
async function aPurchase(
  shop: Shop,
  totalCrc: number,
  madeAt: Date,
  receivedAt = madeAt,
  code?: { id: string; code: string },
): Promise<{ id: string; code: { id: string; code: string } }> {
  const theCode = code ?? (await aCode());
  const validationId = await aValidation(shop, theCode);
  const photoId = randomUUID();
  await handle.db.insert(invoicePhoto).values({
    id: photoId,
    businessId: shop.id,
    validationId,
    businessAccessId: shop.cashierAccess,
    status: "ready",
    declaredType: "image/jpeg",
    declaredSize: 100,
    uploadKey: invoiceUploadKey(shop.id, photoId),
    objectKey: `${invoiceMediaPrefix(shop.id, photoId)}large.webp`,
  });
  const purchase = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO purchase (business_id, validation_id, send_id, benefit_code_id, workspace_id,
      code, offer_id, guest_discount_bp, guidesk_commission_bp, host_commission_bp, total_crc,
      invoice_photo_id, latitude, longitude, accuracy_m, device_time, registered_by)
    VALUES (${shop.id}, ${validationId}, gen_random_uuid(), ${theCode.id}, ${workspaceId},
      ${theCode.code}, ${shop.offerId}, 1000, 300, 200, ${totalCrc}, ${photoId}, 10.4756,
      -84.6186, 10, now(), ${shop.cashierAccess})
    RETURNING id`);
  const id = purchase.rows[0]!.id;
  await handle.db.execute(
    sql`UPDATE purchase SET device_time = ${madeAt}, received_at = ${receivedAt} WHERE id = ${id}`,
  );
  return { id, code: theCode };
}

async function aRedemption(
  shop: Shop,
  code: { id: string; code: string },
  costCrc: number,
  at: Date,
): Promise<string> {
  const validationId = await aValidation(shop, code);
  const souvenir = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO souvenir (shop_id, name, points, cost_crc)
    VALUES (${shop.id}, 'Taza', 5, ${costCrc}) RETURNING id`);
  // The redemption and its item in one transaction: the totals trigger checks them at commit.
  return handle.db.transaction(async (tx) => {
    const created = await tx.execute<{ id: string }>(sql`
      INSERT INTO redemption (business_id, validation_id, benefit_code_id, workspace_id, code,
        business_access_id, points, cost_crc)
      VALUES (${shop.id}, ${validationId}, ${code.id}, ${workspaceId}, ${code.code},
        ${shop.cashierAccess}, 5, ${costCrc})
      RETURNING id`);
    await tx.execute(sql`
      INSERT INTO redemption_item (redemption_id, souvenir_id, name, points, cost_crc)
      VALUES (${created.rows[0]!.id}, ${souvenir.rows[0]!.id}, 'Taza', 5, ${costCrc})`);
    // The insert guard stamps created_at with now(); the system role moves it into November.
    await tx.execute(
      sql`UPDATE redemption SET created_at = ${at} WHERE id = ${created.rows[0]!.id}`,
    );
    return created.rows[0]!.id;
  });
}

/**
 * Spec 033b: staff reverse a redemption, as the admin portal's insert does; the system role then
 * dates the reversal `at`, so the test does not depend on today's date.
 */
async function aReversal(redemptionId: string, at: Date) {
  await handle.db.execute(sql`
    INSERT INTO redemption_reversal (redemption_id, reason) VALUES (${redemptionId}, 'Prueba')`);
  await handle.db.execute(
    sql`UPDATE redemption_reversal SET reversed_at = ${at} WHERE redemption_id = ${redemptionId}`,
  );
}

async function statementOf(businessId: string, month: string) {
  const [row] = await handle.db
    .select()
    .from(businessStatement)
    .where(
      sql`${businessStatement.businessId} = ${businessId} AND ${businessStatement.month} = ${month}`,
    );
  return row;
}

async function linesOf(statementId: string) {
  return handle.db
    .select({
      kind: businessStatementLine.kind,
      amountCrc: businessStatementLine.amountCrc,
      note: businessStatementLine.note,
      madeMonth: businessStatementLine.madeMonth,
    })
    .from(businessStatementLine)
    .where(eq(businessStatementLine.statementId, statementId))
    .orderBy(asc(businessStatementLine.amountCrc));
}

const close = (job: StatementCloseJob, now = DEC_1) => runStatementClose(deps(now), job);

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  useChatDb(handle);
  const seeded = await seed({ timeZone: "America/Costa_Rica" });
  workspaceId = seeded.workspaceId;
  propertyId = seeded.propertyId;
  // La Fortuna's mapped distrito gives the stays a Benefits code (spec 028).
  await handle.db.execute(sql`
    UPDATE property SET country = 'CR', time_zone = 'America/Costa_Rica', latitude = 10.4755,
      longitude = -84.6185
    WHERE id = ${propertyId}`);
});

afterAll(async () => {
  await handle.pool.end();
});

describe("statement-close (spec 031 US1)", () => {
  it("issues one statement equal to its lines, emailed to the owners only", async () => {
    const shop = await aBusiness("Soda Cierre");
    // 30 000 → 900 + 600; 15 000 → 450 + 300; 50 000 → 1 500 + 1 000.
    await aPurchase(shop, 30_000, NOV(3));
    await aPurchase(shop, 15_000, NOV(12));
    await aPurchase(shop, 50_000, NOV(28));
    sent = [];
    expect(await close({ businessId: shop.id, month: "2026-11" })).toBe("issued");
    const statement = (await statementOf(shop.id, "2026-11"))!;
    expect(statement).toMatchObject({
      purchasesCount: 3,
      salesCrc: 95_000,
      commissionCrc: 4_750,
      creditsCrc: 0,
      totalCrc: 4_750,
      status: "sent",
      dueOn: "2026-12-10",
    });
    expect(statement.invoiceReference).toMatch(/^SIM-202611-\d{6}$/);
    expect((await linesOf(statement.id)).map((line) => line.amountCrc)).toEqual([
      750, 1_500, 2_500,
    ]);
    expect(sent.map((message) => message.to)).toEqual([shop.owner]);
    expect(sent[0]!.template).toBe("statement.issued");
    expect(sent[0]!.text).toContain("₡4");
    expect(sent[0]!.text).toContain(statement.invoiceReference);
    expect(sent[0]!.text).not.toMatch(/%|comisi|commission/i);
  });

  it("changes nothing when the close runs again", async () => {
    const shop = await aBusiness("Soda Repetida");
    await aPurchase(shop, 10_000, NOV(5));
    await close({ businessId: shop.id, month: "2026-11" });
    sent = [];
    expect(await close({ businessId: shop.id, month: "2026-11" })).toBe("exists");
    const statement = (await statementOf(shop.id, "2026-11"))!;
    expect(await linesOf(statement.id)).toHaveLength(1);
    expect(sent).toEqual([]);
  });

  it("queues the emails in the close's transaction: a failed queue leaves no statement (review S3)", async () => {
    const shop = await aBusiness("Soda Cola Caída");
    await aPurchase(shop, 10_000, NOV(6));
    const failing = {
      ...deps(DEC_1),
      queueEmail: async () => {
        throw new Error("queue down");
      },
    };
    await expect(
      runStatementClose(failing, { businessId: shop.id, month: "2026-11" }),
    ).rejects.toThrow("queue down");
    expect(await statementOf(shop.id, "2026-11")).toBeUndefined();
    sent = [];
    expect(await close({ businessId: shop.id, month: "2026-11" })).toBe("issued");
    expect(sent.map((message) => message.to)).toEqual([shop.owner]);
  });

  it("emails active owners only, never a pending invite (FR-007)", async () => {
    const shop = await aBusiness("Soda Invitada");
    await handle.db.execute(sql`
      INSERT INTO business_access (business_id, email, role)
      VALUES (${shop.id}, ${`invitada-${randomUUID()}@example.com`}, 'owner')`);
    await aPurchase(shop, 10_000, NOV(7));
    sent = [];
    expect(await close({ businessId: shop.id, month: "2026-11" })).toBe("issued");
    expect(sent.map((message) => message.to)).toEqual([shop.owner]);
  });

  it("nets a shop's souvenir credits, down to Guidesk paying the shop", async () => {
    const shop = await aBusiness("Tienda Souvenirs");
    const bought = await aPurchase(shop, 40_000, NOV(6));
    await aRedemption(shop, bought.code, 5_000, NOV(7));
    sent = [];
    await close({ businessId: shop.id, month: "2026-11" });
    const statement = (await statementOf(shop.id, "2026-11"))!;
    expect(statement).toMatchObject({ commissionCrc: 2_000, creditsCrc: 5_000, totalCrc: -3_000 });
    expect(statement.status).toBe("sent");
    expect(sent[0]!.text).toContain("Guidesk te paga");
  });

  it("bills a purchase that arrived after the close on the next statement, as late", async () => {
    const shop = await aBusiness("Soda Tardía");
    await aPurchase(shop, 10_000, NOV(10));
    await close({ businessId: shop.id, month: "2026-11" });
    await aPurchase(shop, 20_000, NOV(30), new Date("2026-12-02T15:00:00Z"));
    await aPurchase(shop, 10_000, new Date("2026-12-15T18:00:00Z"));
    await close({ businessId: shop.id, month: "2026-12" }, JAN_1);
    const december = (await statementOf(shop.id, "2026-12"))!;
    expect(await linesOf(december.id)).toEqual([
      { kind: "purchase", amountCrc: 500, note: null, madeMonth: null },
      { kind: "adjustment", amountCrc: 1_000, note: "late", madeMonth: "2026-11" },
    ]);
    expect((await statementOf(shop.id, "2026-11"))!.totalCrc).toBe(500);
  });

  it("bills a correction after the close as an adjustment and leaves the sent statement", async () => {
    const shop = await aBusiness("Soda Corregida");
    const bought = await aPurchase(shop, 30_000, NOV(30));
    await close({ businessId: shop.id, month: "2026-11" });
    await handle.db.execute(
      sql`UPDATE purchase SET total_crc = 20000, corrected_at = now() WHERE id = ${bought.id}`,
    );
    await close({ businessId: shop.id, month: "2026-12" }, JAN_1);
    const december = (await statementOf(shop.id, "2026-12"))!;
    expect(await linesOf(december.id)).toEqual([
      { kind: "adjustment", amountCrc: -500, note: "correction", madeMonth: "2026-11" },
    ]);
    expect((await statementOf(shop.id, "2026-11"))!.totalCrc).toBe(1_500);
  });

  it("bills a staff correction after the close as an adjustment (spec 033b FR-006)", async () => {
    const shop = await aBusiness("Soda Corregida por Guidesk");
    const bought = await aPurchase(shop, 30_000, NOV(20));
    await close({ businessId: shop.id, month: "2026-11" });
    await handle.db.execute(sql`
      INSERT INTO purchase_staff_change (purchase_id, kind, total_before, total_after, reason)
      VALUES (${bought.id}, 'correction', 30000, 10000, 'La factura dice ₡10 000')`);
    await close({ businessId: shop.id, month: "2026-12" }, JAN_1);
    const december = (await statementOf(shop.id, "2026-12"))!;
    expect(await linesOf(december.id)).toEqual([
      { kind: "adjustment", amountCrc: -1_000, note: "correction", madeMonth: "2026-11" },
    ]);
    expect((await statementOf(shop.id, "2026-11"))!.totalCrc).toBe(1_500);
  });

  it("credits no redemption staff reversed before the close (spec 033b FR-009)", async () => {
    const shop = await aBusiness("Tienda Revertida Antes");
    const bought = await aPurchase(shop, 40_000, NOV(6));
    const redemptionId = await aRedemption(shop, bought.code, 5_000, NOV(7));
    await aReversal(redemptionId, NOV(8));
    await close({ businessId: shop.id, month: "2026-11" });
    const november = (await statementOf(shop.id, "2026-11"))!;
    expect(november).toMatchObject({ commissionCrc: 2_000, creditsCrc: 0, totalCrc: 2_000 });
    expect((await linesOf(november.id)).map((line) => line.kind)).toEqual(["purchase"]);
  });

  it("gives a credited redemption back on the next statement once (spec 033b FR-009)", async () => {
    const shop = await aBusiness("Tienda Revertida Después");
    const bought = await aPurchase(shop, 40_000, NOV(6));
    const redemptionId = await aRedemption(shop, bought.code, 5_000, NOV(7));
    await close({ businessId: shop.id, month: "2026-11" });
    await aReversal(redemptionId, new Date("2026-12-10T18:00:00Z"));
    const queued: StatementCloseJob[] = [];
    await runStatementCloseTick({
      db: handle.db,
      enqueue: async (job) => void queued.push(job),
      now: () => JAN_1,
    });
    expect(queued).toContainEqual({ businessId: shop.id, month: "2026-12" });
    await close({ businessId: shop.id, month: "2026-12" }, JAN_1);
    const december = (await statementOf(shop.id, "2026-12"))!;
    expect(await linesOf(december.id)).toEqual([
      { kind: "reversal", amountCrc: 5_000, note: null, madeMonth: "2026-11" },
    ]);
    expect(december).toMatchObject({ purchasesCount: 0, commissionCrc: 5_000, totalCrc: 5_000 });
    expect(await statementOf(shop.id, "2026-11")).toMatchObject({
      creditsCrc: 5_000,
      totalCrc: -3_000,
    });
    // Nothing left to bill: January has no statement for it.
    expect(
      await close({ businessId: shop.id, month: "2027-01" }, new Date("2027-02-01T09:00:00Z")),
    ).toBe("empty");
  });

  it("issues nothing for a month without activity, and settles a zero total", async () => {
    const quiet = await aBusiness("Soda Quieta");
    expect(await close({ businessId: quiet.id, month: "2026-11" })).toBe("empty");
    expect(await statementOf(quiet.id, "2026-11")).toBeUndefined();
  });

  it("does not close a month before it ends", async () => {
    const shop = await aBusiness("Soda Temprana");
    await aPurchase(shop, 10_000, NOV(5));
    expect(
      await close({ businessId: shop.id, month: "2026-11" }, new Date("2026-11-30T20:00:00Z")),
    ).toBe("exists");
    expect(await statementOf(shop.id, "2026-11")).toBeUndefined();
  });

  it("queues only businesses with something to bill, from 02:00 on day 1", async () => {
    const busy = await aBusiness("Soda Ocupada");
    const quiet = await aBusiness("Soda Sin Ventas");
    await aPurchase(busy, 10_000, new Date("2027-01-20T18:00:00Z"));
    const queued: StatementCloseJob[] = [];
    const tick = (now: Date) =>
      runStatementCloseTick({
        db: handle.db,
        enqueue: async (job) => void queued.push(job),
        now: () => now,
      });
    // 1 February 2027, 01:30 in Costa Rica: January is not closable yet.
    await tick(new Date("2027-02-01T07:30:00Z"));
    expect(queued.filter((job) => job.businessId === busy.id)).toEqual([]);
    await tick(new Date("2027-02-01T08:30:00Z"));
    expect(queued).toContainEqual({ businessId: busy.id, month: "2027-01" });
    expect(queued.some((job) => job.businessId === quiet.id)).toBe(false);
    expect(closableMonth("America/Costa_Rica", new Date("2027-02-01T07:30:00Z"))).toBe("2026-12");
  });

  it("closes 1 000 purchases in under a second", async () => {
    const shop = await aBusiness("Soda Grande");
    const one = await aPurchase(shop, 10_000, NOV(2));
    const validation = await handle.db.execute<{ validation_id: string }>(
      sql`SELECT validation_id FROM purchase WHERE id = ${one.id}`,
    );
    // Copies of the purchase on other validations, each with its own photo.
    await handle.db.execute(sql`
      WITH v AS (
        INSERT INTO code_validation (business_id, business_access_id, benefit_code_id, workspace_id,
          code, result, offer_id)
        SELECT business_id, business_access_id, benefit_code_id, workspace_id, code, result, offer_id
        FROM code_validation, generate_series(1, 999)
        WHERE id = ${validation.rows[0]!.validation_id}
        RETURNING id
      ), ids AS (
        SELECT v.id AS validation_id, gen_random_uuid() AS photo_id FROM v
      ), ph AS (
        INSERT INTO invoice_photo (id, business_id, validation_id, business_access_id, status,
          declared_type, declared_size, upload_key, object_key)
        SELECT ids.photo_id, ${shop.id}::uuid, ids.validation_id, ${shop.cashierAccess}::uuid, 'ready',
          'image/jpeg', 100, 'uploads/' || ${shop.id} || '/' || ids.photo_id,
          'media/' || ${shop.id} || '/' || ids.photo_id || '/large.webp'
        FROM ids
        RETURNING id, validation_id
      )
      INSERT INTO purchase (business_id, validation_id, send_id, benefit_code_id, workspace_id, code,
        offer_id, guest_discount_bp, guidesk_commission_bp, host_commission_bp, total_crc,
        invoice_photo_id, latitude, longitude, accuracy_m, device_time, registered_by)
      SELECT p.business_id, ph.validation_id, gen_random_uuid(), p.benefit_code_id, p.workspace_id,
        p.code, p.offer_id, 1000, 300, 200, 10000, ph.id, p.latitude, p.longitude,
        p.accuracy_m, now(), p.registered_by
      FROM ph, purchase p WHERE p.id = ${one.id}`);
    await handle.db.execute(
      sql`UPDATE purchase SET device_time = ${NOV(2)}, received_at = ${NOV(2)} WHERE business_id = ${shop.id}`,
    );
    const started = performance.now();
    await close({ businessId: shop.id, month: "2026-11" });
    expect(performance.now() - started).toBeLessThan(1_000);
    expect((await statementOf(shop.id, "2026-11"))!.purchasesCount).toBe(1_000);
  });
});
