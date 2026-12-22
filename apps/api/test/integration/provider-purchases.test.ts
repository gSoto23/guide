import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  ProviderInvoiceUpload,
  ProviderPurchases,
  ProviderPurchaseView,
  ProviderValidationView,
} from "@guidesk/contracts";
import type { LocalObjectStorage } from "@guidesk/integrations";
import { OBJECT_STORAGE } from "../../src/uploads/storage.provider.js";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { insertBusiness, insertZone, liveCode } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { insertStay, seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { addAccess, providerCall, queryCounter } from "./provider-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 029 US3 and US4 (T032, T043; FR-015 to FR-023, FR-029, FR-036, FR-043): the invoice photo
 * link, one purchase per validation idempotent by `sendId`, the refusals, the device time, the
 * 30-minute correction window, Compras and the invoice link. Fictional houses and businesses in
 * Peru, where no other test file puts any.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house = "";
let picanteria = "";
let otra = "";
let tienda = "";

const LIMA = "America/Lima";
const CUSCO = { latitude: -13.5319, longitude: -71.9675 };
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);

function dayIn(timeZone: string, offset: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offset * 24 * 60 * 60 * 1000));
}

async function newCode(): Promise<string> {
  const stayId = await insertStay(db, team.workspaceId, house, {
    checkInDate: dayIn(LIMA, -1),
    checkoutDate: dayIn(LIMA, 3),
  });
  return (await liveCode(db, stayId))!;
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

async function validated(who: Access, code?: string): Promise<string> {
  const response = await call(who, "POST", "/validations", { code: code ?? (await newCode()) });
  expect(response.statusCode, response.body).toBe(201);
  return response.json<ProviderValidationView>().validationId;
}

/** A photo link for the validation, and the file uploaded through it unless told otherwise. */
async function photo(who: Access, validationId: string, upload = true): Promise<string> {
  const response = await call(who, "POST", "/invoice-photos", {
    validationId,
    contentType: "image/jpeg",
    size: JPEG.length,
  });
  expect(response.statusCode, response.body).toBe(201);
  const body = response.json<ProviderInvoiceUpload>();
  if (upload) {
    const storage = ctx.app.get<LocalObjectStorage>(OBJECT_STORAGE);
    const stored = await storage.acceptUpload(body.upload.fields, {
      contentType: "image/jpeg",
      bytes: JPEG,
    });
    expect(stored.ok).toBe(true);
  }
  return body.photoId;
}

function purchaseBody(validationId: string, photoId: string, patch: object = {}) {
  return {
    validationId,
    sendId: randomUUID(),
    photoId,
    totalCrc: 18_000,
    ...CUSCO,
    accuracyM: 12,
    deviceTime: new Date().toISOString(),
    ...patch,
  };
}

/** A commission rounded half up to the colón, as the generated columns compute it. */
const half = (total: number, bp: number) => Math.floor((total * bp + 5_000) / 10_000);

async function pointsOf(code: string): Promise<number[]> {
  const { rows } = await db.query<{ points: number }>(
    `SELECT e.points FROM points_entry e JOIN benefit_code c ON c.id = e.benefit_code_id
     WHERE c.code = $1 ORDER BY e.created_at, e.id`,
    [code],
  );
  return rows.map((row) => row.points);
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "provcompra");
  await insertZone(db, "cusco-029", "Cusco", "CUZ", CUSCO, 15);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa Cusco Prueba', ARRAY['es'], 'ready', 'manual', 'PE', $2, $3, $4, $5)
     RETURNING id`,
    [team.workspaceId, LIMA, CUSCO.latitude, CUSCO.longitude, team.owner.userId],
  );
  house = rows[0]!.id;
  const inCusco = { country: "PE", latitude: -13.53, longitude: -71.96 };
  picanteria = await insertBusiness(db, { name: "Picantería Cusco", ...inCusco });
  otra = await insertBusiness(db, { name: "Café Cusco", ...inCusco });
  tienda = await insertBusiness(db, {
    name: "Tienda Cusco",
    category: "souvenirs",
    discountBp: null,
    ...inCusco,
  });
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("POST …/invoice-photos (FR-023, AC-SEC-009)", () => {
  it("gives a 10-minute link bound to the validation, for a JPEG or WebP of at most 1 MB", async () => {
    const caja = await access(picanteria, "cashier", "caja-foto");
    const validationId = await validated(caja);
    const response = await call(caja, "POST", "/invoice-photos", {
      validationId,
      contentType: "image/webp",
      size: 1024 * 1024,
    });
    expect(response.statusCode, response.body).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    const body = response.json<ProviderInvoiceUpload>();
    const minutes = (Date.parse(body.upload.expiresAt) - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(9);
    expect(minutes).toBeLessThanOrEqual(10);
    const { rows } = await db.query<{ upload_key: string; status: string; validation_id: string }>(
      `SELECT upload_key, status, validation_id FROM invoice_photo WHERE id = $1`,
      [body.photoId],
    );
    expect(rows[0]).toEqual({
      upload_key: `uploads/${picanteria}/${body.photoId}`,
      status: "uploading",
      validation_id: validationId,
    });

    for (const refused of [
      { contentType: "image/png", size: 1000 },
      { contentType: "image/jpeg", size: 1024 * 1024 + 1 },
      { contentType: "image/jpeg", size: 0 },
    ]) {
      const answer = await call(caja, "POST", "/invoice-photos", { validationId, ...refused });
      expect(answer.statusCode).toBe(422);
    }
    const other = await access(otra, "cashier", "caja-otra-foto");
    const foreign = await call(other, "POST", "/invoice-photos", {
      validationId,
      contentType: "image/jpeg",
      size: 1000,
    });
    expect(foreign.statusCode).toBe(404);
  });

  it("refuses a validation that is not valid, and leaves its age to the purchase", async () => {
    const caja = await access(picanteria, "cashier", "caja-foto-vieja");
    const unknown = await validated(caja, "CUZ-2222-3333");
    const notValid = await call(caja, "POST", "/invoice-photos", {
      validationId: unknown,
      contentType: "image/jpeg",
      size: 1000,
    });
    expect(notValid.statusCode).toBe(409);
    expect(notValid.json<{ code: string }>().code).toBe("validation_not_valid");

    // Kept on the phone (US4 scenario 7): bought 23 hours after the validation, sent 25 hours
    // after it. The new photo link and the purchase both go through; the device time decides.
    const kept = await validated(caja);
    const validatedAt = Date.now() - 25 * 60 * 60_000;
    await db.query(`UPDATE code_validation SET created_at = $2 WHERE id = $1`, [
      kept,
      new Date(validatedAt),
    ]);
    const photoId = await photo(caja, kept);
    const deviceTime = new Date(validatedAt + 23 * 60 * 60_000).toISOString();
    const registered = await call(
      caja,
      "POST",
      "/purchases",
      purchaseBody(kept, photoId, { deviceTime }),
    );
    expect(registered.statusCode, registered.body).toBe(201);
    expect(registered.json<ProviderPurchaseView>().deviceTime).toBe(deviceTime);

    // Bought after the 24 hours: the purchase refuses it, whatever the photo link said.
    const late = await validated(caja);
    await db.query(
      `UPDATE code_validation SET created_at = now() - interval '25 hours' WHERE id = $1`,
      [late],
    );
    const expired = await call(
      caja,
      "POST",
      "/purchases",
      purchaseBody(late, await photo(caja, late)),
    );
    expect(expired.statusCode).toBe(409);
    expect(expired.json<{ code: string }>().code).toBe("validation_expired");
  });

  it("gives at most 60 links per access in 10 minutes, counted apart from purchases (SEC-24)", async () => {
    const caja = await access(picanteria, "cashier", "caja-fotos-muchas");
    const validationId = await validated(caja);
    const link = () =>
      call(caja, "POST", "/invoice-photos", {
        validationId,
        contentType: "image/jpeg",
        size: JPEG.length,
      });
    for (let index = 0; index < 59; index += 1) {
      expect((await link()).statusCode).toBe(201);
    }
    const photoId = await photo(caja, validationId);
    const refused = await link();
    expect(refused.statusCode).toBe(429);
    expect(refused.json<{ code: string }>().code).toBe("rate_limited");
    // The purchase writes keep their own count.
    const registered = await call(caja, "POST", "/purchases", purchaseBody(validationId, photoId));
    expect(registered.statusCode, registered.body).toBe(201);
  });
});

describe("POST …/purchases (FR-015 to FR-019, FR-029, AC-SEC-005, AC-SEC-006)", () => {
  it("registers with the offer's snapshot, commission and points, once per validation", async () => {
    const caja = await access(picanteria, "cashier", "caja-compra");
    const code = await newCode();
    const validationId = await validated(caja, code);
    const photoId = await photo(caja, validationId);
    const body = purchaseBody(validationId, photoId);
    const first = await call(caja, "POST", "/purchases", body);
    expect(first.statusCode, first.body).toBe(201);
    expect(first.headers["cache-control"]).toBe("no-store");
    const view = first.json<ProviderPurchaseView>();
    expect(view).toMatchObject({
      validationId,
      code,
      totalCrc: 18_000,
      guestPaysCrc: 16_200,
      points: 18,
      cancelled: false,
      hasInvoice: false,
      registeredByMe: true,
    });
    // The commission is stored, never shown to the business (founder decision, 2026-12-10).
    expect(view).not.toHaveProperty("commissionCrc");
    const stored = await db.query<{ owed: number }>(
      `SELECT guidesk_commission_crc + host_commission_crc AS owed FROM purchase WHERE id = $1`,
      [view.purchaseId],
    );
    expect(stored.rows[0]!.owed).toBe(1_440);
    expect(Date.parse(view.correctableUntil!) - Date.parse(view.receivedAt)).toBe(30 * 60_000);
    expect(await pointsOf(code)).toEqual([18]);
    const { rows } = await db.query<{ status: string }>(
      `SELECT status FROM invoice_photo WHERE id = $1`,
      [photoId],
    );
    expect(rows[0]!.status).toBe("processing");

    const again = await call(caja, "POST", "/purchases", body);
    expect(again.statusCode).toBe(200);
    expect(again.json<ProviderPurchaseView>().purchaseId).toBe(view.purchaseId);
    const second = await call(caja, "POST", "/purchases", { ...body, sendId: randomUUID() });
    expect(second.statusCode).toBe(409);
    expect(second.json<{ code: string }>().code).toBe("already_registered");
    expect(await pointsOf(code)).toEqual([18]);
  });

  it("registers and corrects ₡5,000,000 at the largest rates an offer allows (B1)", async () => {
    // 5 000 000 × 5 000 bp is past `integer`: the commissions are computed in bigint.
    for (const rate of [
      { guidesk: 5000, host: 0 },
      { guidesk: 4999, host: 1 },
    ]) {
      const business = await insertBusiness(db, {
        name: `Restaurante Cusco ${rate.guidesk}`,
        country: "PE",
        latitude: -13.53,
        longitude: -71.96,
        discountBp: null,
      });
      // Offer versions are immutable: this business gets one with the rates under test.
      await db.query(
        `INSERT INTO business_offer (business_id, guest_discount_bp, guidesk_commission_bp,
           host_commission_bp, condition_es, valid_from)
         VALUES ($1, 1000, $2, $3, 'En toda la cuenta', now() - interval '1 day')`,
        [business, rate.guidesk, rate.host],
      );
      const dueno = await access(business, "owner", `dueno-tope-${rate.guidesk}`);
      const validationId = await validated(dueno);
      const created = await call(
        dueno,
        "POST",
        "/purchases",
        purchaseBody(validationId, await photo(dueno, validationId), { totalCrc: 5_000_000 }),
      );
      expect(created.statusCode, created.body).toBe(201);
      // The business owes both commissions, each rounded half up on its own (ADR-0012).
      expect(created.json<ProviderPurchaseView>()).toMatchObject({
        totalCrc: 5_000_000,
        points: 5_000,
      });
      const storedOf = async (id: string) =>
        (
          await db.query<{ guidesk: number; host: number }>(
            `SELECT guidesk_commission_crc AS guidesk, host_commission_crc AS host FROM purchase
             WHERE id = $1`,
            [id],
          )
        ).rows[0];
      expect(await storedOf(created.json<ProviderPurchaseView>().purchaseId)).toEqual({
        guidesk: half(5_000_000, rate.guidesk),
        host: half(5_000_000, rate.host),
      });
      const corrected = await call(
        dueno,
        "PATCH",
        `/purchases/${created.json<ProviderPurchaseView>().purchaseId}`,
        { totalCrc: 4_999_999 },
      );
      expect(corrected.statusCode, corrected.body).toBe(200);
      expect(await storedOf(created.json<ProviderPurchaseView>().purchaseId)).toEqual({
        guidesk: half(4_999_999, rate.guidesk),
        host: half(4_999_999, rate.host),
      });
    }
  });

  it("keeps one purchase and one credit when five sends arrive at once", async () => {
    const caja = await access(picanteria, "cashier", "caja-cinco");
    const code = await newCode();
    const validationId = await validated(caja, code);
    const body = purchaseBody(validationId, await photo(caja, validationId), { totalCrc: 7_500 });
    const answers = await Promise.all(
      Array.from({ length: 5 }, () => call(caja, "POST", "/purchases", body)),
    );
    expect(answers.map((answer) => answer.statusCode).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(
      new Set(answers.map((answer) => answer.json<ProviderPurchaseView>().purchaseId)).size,
    ).toBe(1);
    expect(await pointsOf(code)).toEqual([7]);
  });

  it("refuses a missing or foreign photo, a bad location, and validations it may not use", async () => {
    const caja = await access(picanteria, "cashier", "caja-rechazos");
    const validationId = await validated(caja);
    const notUploaded = await photo(caja, validationId, false);
    const fields = async (payload: object) => {
      const answer = await call(caja, "POST", "/purchases", payload);
      expect(answer.statusCode, answer.body).toBe(422);
      return answer.json<{ code: string; fields: Record<string, string[]> }>();
    };
    expect((await fields(purchaseBody(validationId, notUploaded))).fields.photoId).toEqual([
      "not_uploaded",
    ]);
    const otherValidation = await validated(caja);
    const foreignPhoto = await photo(caja, otherValidation);
    expect((await fields(purchaseBody(validationId, foreignPhoto))).fields.photoId).toEqual([
      "not_this_validation",
    ]);
    const good = await photo(caja, validationId);
    const { latitude: _latitude, ...noLatitude } = purchaseBody(validationId, good);
    expect((await fields(noLatitude)).code).toBe("validation_failed");
    expect((await fields(purchaseBody(validationId, good, { latitude: 91 }))).code).toBe(
      "validation_failed",
    );
    expect((await fields(purchaseBody(validationId, good, { totalCrc: 0 }))).code).toBe(
      "validation_failed",
    );

    const problem = async (payload: object, who: Access = caja) => {
      const answer = await call(who, "POST", "/purchases", payload);
      return [answer.statusCode, answer.json<{ code: string }>().code];
    };
    const unknown = await validated(caja, "CUZ-4444-5555");
    expect(await problem(purchaseBody(unknown, good))).toEqual([409, "validation_not_valid"]);
    const old = await validated(caja);
    const oldPhoto = await photo(caja, old);
    await db.query(
      `UPDATE code_validation SET created_at = now() - interval '25 hours' WHERE id = $1`,
      [old],
    );
    expect(await problem(purchaseBody(old, oldPhoto))).toEqual([409, "validation_expired"]);
    const other = await access(otra, "cashier", "caja-ajena");
    expect(await problem(purchaseBody(validationId, good), other)).toEqual([404, "not_found"]);

    const shop = await access(tienda, "cashier", "caja-sin-oferta");
    const shopValidation = await validated(shop);
    const shopPhoto = await photo(shop, shopValidation);
    expect(await problem(purchaseBody(shopValidation, shopPhoto), shop)).toEqual([409, "no_offer"]);

    const fuera = await insertBusiness(db, {
      name: "Picantería Fuera",
      country: "PE",
      latitude: -13.53,
      longitude: -71.96,
    });
    const out = await access(fuera, "owner", "dueno-fuera-compra");
    const outValidation = await validated(out);
    const outPhoto = await photo(out, outValidation);
    await db.query(`UPDATE business SET status = 'out' WHERE id = $1`, [fuera]);
    expect(await problem(purchaseBody(outValidation, outPhoto), out)).toEqual([
      409,
      "business_out",
    ]);
  });

  it("clamps a device time ahead of the server and keeps a late one, with arrival as the start", async () => {
    const caja = await access(picanteria, "cashier", "caja-hora");
    const ahead = await validated(caja);
    const answer = await call(
      caja,
      "POST",
      "/purchases",
      purchaseBody(ahead, await photo(caja, ahead), {
        deviceTime: new Date(Date.now() + 60 * 60_000).toISOString(),
      }),
    );
    expect(answer.statusCode, answer.body).toBe(201);
    const clamped = answer.json<ProviderPurchaseView>();
    expect(Date.parse(clamped.deviceTime) - Date.parse(clamped.receivedAt)).toBe(5 * 60_000);
    const { rows } = await db.query(
      `SELECT 1 FROM audit_warning WHERE rule = 'device_time_odd' AND purchase_id = $1`,
      [clamped.purchaseId],
    );
    expect(rows).toHaveLength(1);

    // Kept on the phone for 3 hours (US4): both times stay, the window starts at arrival.
    const late = await validated(caja);
    await db.query(
      `UPDATE code_validation SET created_at = now() - interval '4 hours' WHERE id = $1`,
      [late],
    );
    const deviceTime = new Date(Date.now() - 3 * 60 * 60_000).toISOString();
    const kept = (
      await call(
        caja,
        "POST",
        "/purchases",
        purchaseBody(late, await photo(caja, late), { deviceTime }),
      )
    ).json<ProviderPurchaseView>();
    expect(kept.deviceTime).toBe(deviceTime);
    expect(Date.now() - Date.parse(kept.receivedAt)).toBeLessThan(60_000);
    expect(Date.parse(kept.correctableUntil!) - Date.parse(kept.receivedAt)).toBe(30 * 60_000);
    const { rows: odd } = await db.query(
      `SELECT 1 FROM audit_warning WHERE rule = 'device_time_odd' AND purchase_id = $1`,
      [kept.purchaseId],
    );
    expect(odd).toHaveLength(0);

    // Kept overnight: Compras files it under the day of the device time (Lima is UTC-5 all year).
    const lastNight = new Date(Date.parse(`${dayIn(LIMA, 0)}T00:00:00-05:00`) - 60 * 60_000);
    const overnight = await validated(caja);
    await db.query(`UPDATE code_validation SET created_at = $2 WHERE id = $1`, [
      overnight,
      new Date(lastNight.getTime() - 60 * 60_000),
    ]);
    const filed = (
      await call(
        caja,
        "POST",
        "/purchases",
        purchaseBody(overnight, await photo(caja, overnight), {
          deviceTime: lastNight.toISOString(),
        }),
      )
    ).json<ProviderPurchaseView>();
    // Yesterday is the Dueño's to read; the Caja sees today (FR-035).
    const dueno = await access(picanteria, "owner", "dueno-hora");
    const listed = async (who: Access, day: string) =>
      (await call(who, "GET", `/purchases?day=${day}`))
        .json<ProviderPurchases>()
        .purchases.map((item) => item.purchaseId);
    expect(await listed(dueno, dayIn(LIMA, -1))).toContain(filed.purchaseId);
    expect(await listed(dueno, dayIn(LIMA, 0))).not.toContain(filed.purchaseId);
    expect(await listed(caja, dayIn(LIMA, 0))).not.toContain(filed.purchaseId);
    expect((await call(caja, "GET", `/purchases?day=${dayIn(LIMA, -1)}`)).statusCode).toBe(404);
  });
});

describe("corrections and cancellations (FR-020, AC-SEC-007)", () => {
  it("registers without a photo, keeps the location required, and takes one later (spec 039)", async () => {
    const caja = await access(picanteria, "cashier", "caja-sin-foto");
    const code = await newCode();
    const validationId = await validated(caja, code);
    const { photoId: _photoId, ...noPhoto } = purchaseBody(validationId, "");
    const { latitude: _latitude, ...noLocation } = noPhoto;
    const refused = await call(caja, "POST", "/purchases", noLocation);
    expect(refused.statusCode, refused.body).toBe(422);
    expect(refused.json<{ code: string }>().code).toBe("validation_failed");

    const created = await call(caja, "POST", "/purchases", noPhoto);
    expect(created.statusCode, created.body).toBe(201);
    const view = created.json<ProviderPurchaseView>();
    expect(view).toMatchObject({
      totalCrc: 18_000,
      points: 18,
      hasInvoice: false,
      hasPhoto: false,
    });
    expect(await pointsOf(code)).toEqual([18]);
    const stored = async () =>
      (
        await db.query<{ photo: string | null }>(
          `SELECT invoice_photo_id AS photo FROM purchase WHERE id = $1`,
          [view.purchaseId],
        )
      ).rows[0]!.photo;
    expect(await stored()).toBeNull();

    // Staff see it in every list, with «Sin foto» and no photo link (FR-032), and «Facturas por
    // revisar» lists it like any other purchase still to review.
    const staff = (await staffAccount(ctx, db, { passkey: true })).cookie;
    const toReview = await adminCall(
      ctx,
      staff,
      "GET",
      `/purchases?tab=invoices&businessId=${picanteria}`,
    );
    expect(toReview.statusCode, toReview.body).toBe(200);
    expect(
      toReview
        .json<{ items: { id: string; hasPhoto: boolean; review: string }[] }>()
        .items.find((item) => item.id === view.purchaseId),
    ).toMatchObject({ hasPhoto: false, review: "pending" });
    const detail = await adminCall(ctx, staff, "GET", `/purchases/${view.purchaseId}`);
    expect(detail.statusCode, detail.body).toBe(200);
    expect(detail.json<{ hasPhoto: boolean; photo: unknown }>()).toMatchObject({
      hasPhoto: false,
      photo: null,
    });

    // A photo of another validation is still refused; this validation's own is taken (FR-031).
    const foreign = await photo(caja, await validated(caja));
    const wrong = await call(caja, "PATCH", `/purchases/${view.purchaseId}`, { photoId: foreign });
    expect(wrong.statusCode, wrong.body).toBe(422);
    const own = await photo(caja, validationId);
    const added = await call(caja, "PATCH", `/purchases/${view.purchaseId}`, { photoId: own });
    expect(added.statusCode, added.body).toBe(200);
    // Spec 039: the panel's «Sin foto» goes once a photo is given, before the worker cleans it.
    expect(added.json<ProviderPurchaseView>()).toMatchObject({ hasPhoto: true, hasInvoice: false });
    expect(await stored()).toBe(own);
    const after = await adminCall(ctx, staff, "GET", `/purchases/${view.purchaseId}`);
    expect(after.json<{ hasPhoto: boolean }>().hasPhoto).toBe(true);
  });

  it("still refuses a rejected photo, when registering and in a correction (spec 039 AC-SEC-003)", async () => {
    const caja = await access(picanteria, "cashier", "caja-foto-rechazada");
    const validationId = await validated(caja);
    const rejected = await photo(caja, validationId);
    await db.query(
      `UPDATE invoice_photo SET status = 'rejected', reject_reason = 'unreadable' WHERE id = $1`,
      [rejected],
    );

    const refused = await call(caja, "POST", "/purchases", purchaseBody(validationId, rejected));
    expect(refused.statusCode, refused.body).toBe(422);
    expect(refused.json<{ code: string }>().code).toBe("validation_failed");

    const { photoId: _photoId, ...noPhoto } = purchaseBody(validationId, "");
    const created = await call(caja, "POST", "/purchases", noPhoto);
    expect(created.statusCode, created.body).toBe(201);
    const path = `/purchases/${created.json<ProviderPurchaseView>().purchaseId}`;
    const corrected = await call(caja, "PATCH", path, { photoId: rejected });
    expect(corrected.statusCode, corrected.body).toBe(422);
    const stored = await db.query<{ photo: string | null }>(
      `SELECT invoice_photo_id AS photo FROM purchase WHERE validation_id = $1`,
      [validationId],
    );
    expect(stored.rows).toEqual([{ photo: null }]);
  });

  it("lets the registering access and a Dueño correct and cancel for 30 minutes", async () => {
    const caja = await access(picanteria, "cashier", "caja-corrige");
    const otraCaja = await access(picanteria, "cashier", "caja-mira");
    const dueno = await access(picanteria, "owner", "dueno-corrige");
    const code = await newCode();
    const validationId = await validated(caja, code);
    const created = (
      await call(
        caja,
        "POST",
        "/purchases",
        purchaseBody(validationId, await photo(caja, validationId)),
      )
    ).json<ProviderPurchaseView>();
    const path = `/purchases/${created.purchaseId}`;

    expect((await call(otraCaja, "PATCH", path, { totalCrc: 1_000 })).statusCode).toBe(404);
    expect((await call(otraCaja, "POST", `${path}/cancel`)).statusCode).toBe(404);
    expect((await call(otraCaja, "GET", `/purchases`)).json<ProviderPurchases>().purchases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ purchaseId: created.purchaseId, correctableUntil: null }),
      ]),
    );

    const corrected = await call(dueno, "PATCH", path, { totalCrc: 21_000 });
    expect(corrected.statusCode, corrected.body).toBe(200);
    expect(corrected.json<ProviderPurchaseView>()).toMatchObject({ totalCrc: 21_000, points: 21 });
    const newPhoto = await photo(caja, validationId);
    expect((await call(caja, "PATCH", path, { photoId: newPhoto })).statusCode).toBe(200);
    expect(await pointsOf(code)).toEqual([18, 3]);

    const cancelled = await call(caja, "POST", `${path}/cancel`);
    expect(cancelled.statusCode, cancelled.body).toBe(200);
    expect(cancelled.json<ProviderPurchaseView>()).toMatchObject({ cancelled: true, points: 0 });
    expect((await pointsOf(code)).reduce((sum, points) => sum + points, 0)).toBe(0);
    const twice = await call(caja, "POST", `${path}/cancel`);
    expect(twice.json<{ code: string }>().code).toBe("purchase_cancelled");

    // The validation can be registered again once its purchase is cancelled.
    const again = await call(caja, "POST", "/purchases", purchaseBody(validationId, newPhoto));
    expect(again.statusCode, again.body).toBe(201);

    await db.query(
      `UPDATE purchase SET received_at = now() - interval '31 minutes' WHERE id = $1`,
      [again.json<ProviderPurchaseView>().purchaseId],
    );
    const closed = await call(
      dueno,
      "PATCH",
      `/purchases/${again.json<ProviderPurchaseView>().purchaseId}`,
      { totalCrc: 5_000 },
    );
    expect(closed.statusCode).toBe(409);
    expect(closed.json<{ code: string }>().code).toBe("correction_closed");
  });
});

describe("GET …/purchases and the invoice (FR-022, FR-043)", () => {
  it("lists the day's purchases, the validations still to register and the totals", async () => {
    const dueno = await access(otra, "owner", "dueno-compras");
    const registered = await validated(dueno);
    const created = (
      await call(
        dueno,
        "POST",
        "/purchases",
        purchaseBody(registered, await photo(dueno, registered), { totalCrc: 10_000 }),
      )
    ).json<ProviderPurchaseView>();
    const pending = await validated(dueno);
    const count = queryCounter(ctx);
    let list: ProviderPurchases | undefined;
    const queries = await count(async () => {
      const response = await call(dueno, "GET", "/purchases");
      expect(response.statusCode, response.body).toBe(200);
      expect(response.headers["cache-control"]).toBe("no-store");
      list = response.json<ProviderPurchases>();
    });
    expect(list!.day).toBe(dayIn(LIMA, 0));
    expect(list!.purchases.map((item) => item.purchaseId)).toContain(created.purchaseId);
    expect(list!.purchases.find((item) => item.purchaseId === created.purchaseId)?.hasPhoto).toBe(
      true,
    );
    // Spec 039: «Canjes» is empty at a business that redeemed nothing.
    expect(list!.redemptions).toEqual([]);
    expect(list!.pendingValidations.map((item) => item.validationId)).toEqual([pending]);
    expect(list!.totals).toEqual({
      count: list!.purchases.filter((item) => !item.cancelled).length,
      salesCrc: 10_000,
    });
    const baseline = await count(() =>
      call(dueno, "GET", `/validations/00000000-0000-4000-8000-000000000000`),
    );
    // Spec 039 adds the day's redemptions: one more query.
    expect(queries - (baseline - 1)).toBeLessThanOrEqual(5);
    const yesterday = await call(dueno, "GET", `/purchases?day=${dayIn(LIMA, -1)}`);
    expect(yesterday.json<ProviderPurchases>().purchases).toEqual([]);
  });

  it("lists a code validated twice once, as its latest validation (spec 039 review)", async () => {
    const caja = await access(otra, "cashier", "caja-dos-veces");
    const code = await newCode();
    const first = await validated(caja, code);
    const second = await validated(caja, code);
    const mine = new Set([first, second]);
    const pendingOf = async () => {
      const response = await call(caja, "GET", "/purchases");
      expect(response.statusCode, response.body).toBe(200);
      return response
        .json<ProviderPurchases>()
        .pendingValidations.filter((item) => mine.has(item.validationId))
        .map((item) => item.validationId);
    };
    // A re-scan or a second phone: one row, the latest validation.
    expect(await pendingOf()).toEqual([second]);

    // Registered from it, the code leaves the list; the earlier validation stays out.
    const created = await call(
      caja,
      "POST",
      "/purchases",
      purchaseBody(second, await photo(caja, second)),
    );
    expect(created.statusCode, created.body).toBe(201);
    expect(await pendingOf()).toEqual([]);

    // A later visit is a validation of its own, listed again (one purchase per validation).
    const third = await validated(caja, code);
    mine.add(third);
    expect(await pendingOf()).toEqual([third]);
  });

  it("links to a ready invoice for the business only", async () => {
    const caja = await access(otra, "cashier", "caja-factura");
    const validationId = await validated(caja);
    const photoId = await photo(caja, validationId);
    const created = (
      await call(caja, "POST", "/purchases", purchaseBody(validationId, photoId))
    ).json<ProviderPurchaseView>();
    const path = `/purchases/${created.purchaseId}/invoice`;
    expect((await call(caja, "GET", path)).statusCode).toBe(404);
    await db.query(`UPDATE invoice_photo SET status = 'ready', object_key = $2 WHERE id = $1`, [
      photoId,
      `media/${otra}/${photoId}/large.webp`,
    ]);
    const ready = await call(caja, "GET", path);
    expect(ready.statusCode).toBe(302);
    expect(ready.headers["cache-control"]).toBe("no-store");
    expect(ready.headers.location).toContain(photoId);
    const stranger = await access(picanteria, "owner", "dueno-factura-ajena");
    const foreign = await providerCall(
      ctx,
      stranger.cookie,
      "GET",
      `/businesses/${picanteria}${path}`,
    );
    expect(foreign.statusCode).toBe(404);
  });
});

describe("a removed access (FR-008, FR-039, AC-SEC-012)", () => {
  it("keeps the row and the purchases it registered, and its session gets 404 on the business", async () => {
    const businessId = await insertBusiness(db, {
      name: "Chichería Cusco",
      country: "PE",
      latitude: -13.53,
      longitude: -71.96,
    });
    const caja = await access(businessId, "cashier", "caja-quitada");
    const dueno = await access(businessId, "owner", "dueno-quitada");
    const validationId = await validated(caja);
    const created = await call(
      caja,
      "POST",
      "/purchases",
      purchaseBody(validationId, await photo(caja, validationId)),
    );
    expect(created.statusCode, created.body).toBe(201);
    const purchase = created.json<ProviderPurchaseView>();

    const staff = (await staffAccount(ctx, db, { passkey: true })).cookie;
    const removed = await adminCall(
      ctx,
      staff,
      "DELETE",
      `/businesses/${businessId}/accesses/${caja.accessId}`,
    );
    expect(removed.statusCode, removed.body).toBe(204);

    const attempts = [
      ["GET", "", undefined],
      ["GET", "/purchases", undefined],
      ["GET", "/statement", undefined],
      ["POST", "/validations", { code: await newCode() }],
      ["PATCH", `/purchases/${purchase.purchaseId}`, { totalCrc: 9_000 }],
    ] as const;
    for (const [method, path, payload] of attempts) {
      const response = await call(caja, method, path, payload);
      expect(response.statusCode, `${method} ${path}`).toBe(404);
    }

    const list = (await call(dueno, "GET", "/purchases")).json<ProviderPurchases>();
    expect(list.purchases).toEqual([
      expect.objectContaining({ purchaseId: purchase.purchaseId, registeredByMe: false }),
    ]);
    const { rows } = await db.query<{ status: string; total: number }>(
      `SELECT a.status, p.total_crc AS total
         FROM purchase p JOIN business_access a ON a.id = p.registered_by
        WHERE p.id = $1 AND a.id = $2`,
      [purchase.purchaseId, caja.accessId],
    );
    expect(rows).toEqual([{ status: "removed", total: 18_000 }]);
  });
});
