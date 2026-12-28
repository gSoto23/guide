import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  BusinessDetail,
  ProviderBookingView,
  ProviderBookingVisit,
  ProviderInvoiceUpload,
  ProviderPurchases,
  ProviderValidationView,
} from "@guidesk/contracts";
import type { LocalObjectStorage } from "@guidesk/integrations";
import { OBJECT_STORAGE } from "../../src/uploads/storage.provider.js";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { insertBusiness, insertZone, liveCode } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { insertStay, seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { addAccess, providerCall } from "./provider-helpers.js";
import { createTestApp, PORTAL_URL } from "./test-app.js";

/**
 * Spec 030 US4 (T049; FR-021 to FR-024, R2): after the booking's time. «Vinieron: registrar»
 * records a validation tied to the booking and its purchase ties the booking; an ended code within
 * 24 hours is a `booking` validation; «No llegaron»; a till validation on the booking's day shows
 * the booking and ties its purchase, even after «No llegaron». Fictional houses and businesses in
 * Trinidad, where no other test file puts any.
 */
const TZ = "America/Port_of_Spain";
const PORT_OF_SPAIN = { latitude: 10.66, longitude: -61.51 };
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);
const DAY_MS = 24 * 60 * 60 * 1000;

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let zoneId = "";
let house = "";
let roti = "";
let other = "";

interface Access {
  accessId: string;
  cookie: string;
  businessId: string;
}
let owner: Access;
let caja: Access;
let otherCaja: Access;
let hostCookie = "";
let staffCookie = "";

const dayIn = (offset: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(
    new Date(Date.now() + offset * 24 * 60 * 60 * 1000),
  );
const randomPart = () =>
  Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");

async function access(businessId: string, role: "owner" | "cashier", prefix: string) {
  const email = uniqueEmail(prefix);
  const accessId = await addAccess(db, businessId, email, role);
  return { accessId, cookie: await signIn(ctx, email), businessId } satisfies Access;
}

const call = (who: Access, method: "GET" | "POST", path: string, payload?: unknown) =>
  providerCall(ctx, who.cookie, method, `/businesses/${who.businessId}${path}`, payload);

/** A code valid today, and its id. */
async function liveCodeRow(): Promise<{ id: string; code: string }> {
  const stayId = await insertStay(db, team.workspaceId, house, {
    checkInDate: dayIn(-1),
    checkoutDate: dayIn(3),
  });
  const code = (await liveCode(db, stayId))!;
  const { rows } = await db.query<{ id: string }>(`SELECT id FROM benefit_code WHERE code = $1`, [
    code,
  ]);
  return { id: rows[0]!.id, code };
}

/** A code whose last day was yesterday: its stay left 31 days ago. */
async function endedCodeRow(): Promise<{ id: string; code: string }> {
  // A code lasts to checkout + 30 (ADR-0017): this one's last day was yesterday.
  const stayId = await insertStay(db, team.workspaceId, house, {
    checkInDate: dayIn(-35),
    checkoutDate: dayIn(-31),
  });
  const code = `POS-${randomPart()}-${randomPart()}`;
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO benefit_code (workspace_id, stay_id, zone_id, code) VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [team.workspaceId, stayId, zoneId, code],
  );
  return { id: rows[0]!.id, code };
}

/** A pending booking as the guest API saves it, at 19:00 on `date`. */
async function aBooking(codeId: string, date = dayIn(0), businessId = roti): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO booking (business_id, code_id, local_date, local_time, party_size, language,
       answer_by, over_at)
     VALUES ($1, $2, $3, '19:00', 2, 'en', now() + interval '2 hours', now() + interval '2 hours')
     RETURNING id`,
    [businessId, codeId, date],
  );
  return rows[0]!.id;
}

/** Confirmed by the Caja, then `hoursAgo` past its time when given (the system moves deadlines). */
async function confirmed(codeId: string, hoursAgo?: number, date?: string): Promise<string> {
  const id = await aBooking(codeId, date);
  const response = await call(caja, "POST", `/bookings/${id}/confirm`);
  expect(response.statusCode, response.body).toBe(200);
  if (hoursAgo !== undefined) await pastItsTime(id, hoursAgo);
  return id;
}

async function pastItsTime(id: string, hoursAgo = 1) {
  await db.query(
    `UPDATE booking SET answer_by = now() - make_interval(hours => $2 + 1),
       over_at = now() - make_interval(hours => $2) WHERE id = $1`,
    [id, hoursAgo],
  );
}

async function bookingRow(id: string) {
  const { rows } = await db.query<{ status: string; purchase_id: string | null }>(
    `SELECT status, purchase_id FROM booking WHERE id = $1`,
    [id],
  );
  return rows[0]!;
}

async function validationRow(id: string) {
  const { rows } = await db.query<{
    result: string;
    booking_id: string | null;
    offer_id: string | null;
  }>(`SELECT result, booking_id, offer_id FROM code_validation WHERE id = $1`, [id]);
  return rows[0]!;
}

const visit = (who: Access, id: string) => call(who, "POST", `/bookings/${id}/visit`);
const noShow = (who: Access, id: string) => call(who, "POST", `/bookings/${id}/no-show`);
const viewOf = async (id: string) =>
  (await call(caja, "GET", `/bookings/${id}`)).json<ProviderBookingView>();

/** A photo and a purchase for the validation, as the panel registers them: the purchase's answer. */
async function purchaseResponse(validationId: string, who: Access = caja) {
  const link = await call(who, "POST", "/invoice-photos", {
    validationId,
    contentType: "image/jpeg",
    size: JPEG.length,
  });
  expect(link.statusCode, link.body).toBe(201);
  const upload = link.json<ProviderInvoiceUpload>();
  const storage = ctx.app.get<LocalObjectStorage>(OBJECT_STORAGE);
  expect(
    (await storage.acceptUpload(upload.upload.fields, { contentType: "image/jpeg", bytes: JPEG }))
      .ok,
  ).toBe(true);
  const response = await call(who, "POST", "/purchases", {
    validationId,
    sendId: randomUUID(),
    photoId: upload.photoId,
    totalCrc: 15_000,
    ...PORT_OF_SPAIN,
    accuracyM: 10,
    deviceTime: new Date().toISOString(),
  });
  return response;
}

/** A photo and a purchase for the validation, registered. */
async function register(validationId: string, who: Access = caja) {
  const response = await purchaseResponse(validationId, who);
  expect(response.statusCode, response.body).toBe(201);
  return response.json<{ purchaseId: string }>().purchaseId;
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "bookingsafter");
  zoneId = await insertZone(db, "port-of-spain-030", "Port of Spain", "POS", PORT_OF_SPAIN, 15);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa Woodbrook', ARRAY['en'], 'ready', 'manual', 'TT', $2, $3, $4, $5)
     RETURNING id`,
    [team.workspaceId, TZ, PORT_OF_SPAIN.latitude, PORT_OF_SPAIN.longitude, team.owner.userId],
  );
  house = rows[0]!.id;
  const inTown = { country: "TT", latitude: 10.661, longitude: -61.511 };
  roti = await insertBusiness(db, { name: "Roti Shop Woodbrook", ...inTown });
  other = await insertBusiness(db, { name: "Doubles Stand", ...inTown });
  await db.query(
    `UPDATE business SET booking_enabled = true, booking_whatsapp = '18685550100',
       booking_asks_time = true, booking_asks_party = true WHERE id = $1`,
    [roti],
  );
  owner = await access(roti, "owner", "after-owner");
  caja = await access(roti, "cashier", "after-caja");
  otherCaja = await access(other, "cashier", "after-otra");
  hostCookie = team.owner.cookie;
  staffCookie = (await staffAccount(ctx, db, { passkey: false })).cookie;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("the role matrix's after-the-time rows (SC-004)", () => {
  it("lets the owner and the Caja record a visit and a no-show, and nobody else", async () => {
    const { id: codeId } = await liveCodeRow();
    const visited = await confirmed(codeId, 1);
    const missed = await confirmed(codeId, 1);
    const outsiders: [string, string, number][] = [
      ["access of another business", otherCaja.cookie, 404],
      ["host member", hostCookie, 404],
      ["staff", staffCookie, 404],
    ];
    for (const [name, cookie, status] of outsiders) {
      for (const action of ["visit", "no-show"]) {
        const response = await providerCall(
          ctx,
          cookie,
          "POST",
          `/businesses/${roti}/bookings/${visited}/${action}`,
        );
        expect(response.statusCode, `${name} ${action}`).toBe(status);
      }
    }
    for (const action of ["visit", "no-show"]) {
      const signedOut = await ctx.fastify.inject({
        method: "POST",
        url: `/api/v1/provider/businesses/${roti}/bookings/${visited}/${action}`,
        headers: { origin: PORTAL_URL },
      });
      expect(signedOut.statusCode).toBe(401);
    }
    // Another business's own URL with this booking's id finds nothing either.
    for (const action of ["visit", "no-show"]) {
      const response = await call(otherCaja, "POST", `/bookings/${visited}/${action}`);
      expect(response.statusCode, `own URL ${action}`).toBe(404);
    }
    expect((await visit(owner, visited)).statusCode).toBe(201);
    expect((await noShow(owner, missed)).statusCode).toBe(200);
    expect(await bookingRow(visited)).toMatchObject({ status: "confirmed" });
  });
});

describe("«Vinieron: registrar» (FR-021, FR-022)", () => {
  it("records a validation tied to the booking, once, and its purchase makes it came", async () => {
    const { id: codeId, code } = await liveCodeRow();
    const id = await confirmed(codeId, 1);
    expect(await viewOf(id)).toMatchObject({ past: true, actions: ["visit", "no_show"] });
    const first = await visit(caja, id);
    expect(first.statusCode, first.body).toBe(201);
    const { validationId, code: visitedCode } = first.json<ProviderBookingVisit>();
    expect(visitedCode).toBe(code);
    expect(await validationRow(validationId)).toMatchObject({
      result: "valid",
      booking_id: id,
      offer_id: expect.any(String),
    });
    // A second tap answers the same validation while it can still be registered.
    expect((await visit(owner, id)).json<ProviderBookingVisit>().validationId).toBe(validationId);
    const result = await call(caja, "GET", `/validations/${validationId}`);
    expect(result.json<ProviderValidationView>()).toMatchObject({
      result: "valid",
      booking: { bookingId: id, date: dayIn(0), time: "19:00" },
    });
    const purchaseId = await register(validationId);
    expect(await bookingRow(id)).toEqual({ status: "came", purchase_id: purchaseId });
    expect(await viewOf(id)).toMatchObject({ status: "came", past: false, actions: [] });
    const again = await visit(caja, id);
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ code: "already_registered" });
  });

  it("makes one validation for two taps at the same time", async () => {
    const { id: codeId } = await liveCodeRow();
    const id = await confirmed(codeId, 1);
    const [first, second] = await Promise.all([visit(caja, id), visit(owner, id)]);
    expect([first.statusCode, second.statusCode], `${first.body} ${second.body}`).toEqual([
      201, 201,
    ]);
    expect(first.json<ProviderBookingVisit>().validationId).toBe(
      second.json<ProviderBookingVisit>().validationId,
    );
    const { rows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM code_validation WHERE booking_id = $1`,
      [id],
    );
    expect(rows[0]!.n).toBe(1);
  });

  it("refuses a visit from an access under a validation lock", async () => {
    const { id: codeId } = await liveCodeRow();
    const id = await confirmed(codeId, 1);
    const locked = await access(roti, "cashier", "after-locked");
    // Five unknown codes in 15 minutes lock the access (spec 029 FR-014).
    for (const tail of ["ZZZ2", "ZZZ3", "ZZZ4", "ZZZ5", "ZZZ6"]) {
      await call(locked, "POST", "/validations", { code: `POS-ZZZZ-${tail}` });
    }
    expect((await visit(locked, id)).json()).toMatchObject({ status: 429, code: "access_locked" });
    expect(await bookingRow(id)).toMatchObject({ status: "confirmed" });
  });

  it("refuses before the time, after the 24 hours, and on a booking that isn't confirmed", async () => {
    const { id: codeId } = await liveCodeRow();
    const early = await confirmed(codeId);
    expect((await visit(caja, early)).json()).toMatchObject({ status: 409, code: "not_over" });
    const late = await confirmed(codeId, 25);
    expect(await viewOf(late)).toMatchObject({ past: true, actions: ["no_show"] });
    expect((await visit(caja, late)).json()).toMatchObject({ status: 409, code: "code_ended" });
    const unanswered = await aBooking(codeId);
    await pastItsTime(unanswered);
    expect((await visit(caja, unanswered)).json()).toMatchObject({
      status: 409,
      code: "already_answered",
      current: "unconfirmed",
    });
    const missed = await confirmed(codeId, 1);
    expect((await noShow(caja, missed)).statusCode).toBe(200);
    expect((await visit(caja, missed)).json()).toMatchObject({
      status: 409,
      code: "already_answered",
      current: "no_show",
    });
  });

  it("records a booking validation within 24 hours after the code ended (R2)", async () => {
    const ended = await endedCodeRow();
    const id = await confirmed(ended.id, 2);
    const response = await visit(caja, id);
    expect(response.statusCode, response.body).toBe(201);
    const { validationId } = response.json<ProviderBookingVisit>();
    expect(await validationRow(validationId)).toMatchObject({
      result: "booking",
      booking_id: id,
      offer_id: expect.any(String),
    });
    const view = (
      await call(caja, "GET", `/validations/${validationId}`)
    ).json<ProviderValidationView>();
    expect(view).toMatchObject({
      result: "booking",
      code: ended.code,
      lastDay: dayIn(-1),
      offer: { guestDiscountBp: 1000 },
      registrableUntil: expect.any(String),
      booking: { bookingId: id },
    });
    // Compras lists it as waiting until the purchase arrives.
    const compras = (await call(caja, "GET", "/purchases")).json<ProviderPurchases>();
    expect(compras.pendingValidations.map((item) => item.validationId)).toContain(validationId);
    const purchaseId = await register(validationId);
    expect(await bookingRow(id)).toEqual({ status: "came", purchase_id: purchaseId });
  });

  it("ends a booking validation 24 hours after the booking's time, whenever it was recorded", async () => {
    const ended = await endedCodeRow();
    const id = await confirmed(ended.id, 23);
    const response = await visit(caja, id);
    expect(response.statusCode, response.body).toBe(201);
    const { validationId } = response.json<ProviderBookingVisit>();
    const { rows } = await db.query<{ over_at: Date }>(
      `SELECT over_at FROM booking WHERE id = $1`,
      [id],
    );
    const until = new Date(rows[0]!.over_at.getTime() + DAY_MS).toISOString();
    const view = (
      await call(caja, "GET", `/validations/${validationId}`)
    ).json<ProviderValidationView>();
    expect(view.registrableUntil).toBe(until);
    const waiting = async () =>
      (await call(caja, "GET", "/purchases"))
        .json<ProviderPurchases>()
        .pendingValidations.find((item) => item.validationId === validationId);
    expect((await waiting())?.registrableUntil).toBe(until);
    // Once the booking's 24 hours are over (its time moved back here), Compras drops the
    // validation and its purchase is refused, though the validation itself is an hour old.
    await pastItsTime(id, 25);
    expect(await waiting()).toBeUndefined();
    expect((await purchaseResponse(validationId)).json()).toMatchObject({
      status: 409,
      code: "validation_expired",
    });
    expect(await bookingRow(id)).toEqual({ status: "confirmed", purchase_id: null });
  });

  it("never redeems points from a booking validation (SEC-23)", async () => {
    const shop = await insertBusiness(db, {
      name: "Souvenirs Woodbrook",
      category: "souvenirs",
      country: "TT",
      latitude: 10.661,
      longitude: -61.511,
    });
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO souvenir (shop_id, name, points, cost_crc, active)
       VALUES ($1, 'Mug', 10, 500, true) RETURNING id`,
      [shop],
    );
    const shopCaja = await access(shop, "cashier", "after-shop");
    const ended = await endedCodeRow();
    const id = await aBooking(ended.id, dayIn(0), shop);
    const confirm = await call(shopCaja, "POST", `/bookings/${id}/confirm`);
    expect(confirm.statusCode, confirm.body).toBe(200);
    await pastItsTime(id);
    const visited = await visit(shopCaja, id);
    expect(visited.statusCode, visited.body).toBe(201);
    const { validationId } = visited.json<ProviderBookingVisit>();
    expect(await validationRow(validationId)).toMatchObject({ result: "booking" });
    const redeemed = await call(shopCaja, "POST", "/redemptions", {
      validationId,
      souvenirIds: [rows[0]!.id],
    });
    expect(redeemed.json()).toMatchObject({ status: 409, code: "validation_not_valid" });
  });

  it("refuses an ended code after the 24 hours, and a revoked code", async () => {
    const ended = await endedCodeRow();
    const late = await confirmed(ended.id, 25);
    expect((await visit(caja, late)).json()).toMatchObject({ status: 409, code: "code_ended" });
    const revoked = await liveCodeRow();
    const id = await confirmed(revoked.id, 1);
    await db.query(`UPDATE benefit_code SET revoked_at = now() WHERE id = $1`, [revoked.id]);
    // A past booking keeps its status when the code is revoked (research D9).
    expect(await bookingRow(id)).toMatchObject({ status: "confirmed" });
    expect((await visit(caja, id)).json()).toMatchObject({ status: 409, code: "code_ended" });
  });
});

describe("«No llegaron» (FR-023)", () => {
  it("closes a confirmed booking after its time only, once", async () => {
    const { id: codeId } = await liveCodeRow();
    const early = await confirmed(codeId);
    expect((await noShow(caja, early)).json()).toMatchObject({ status: 409, code: "not_over" });
    const id = await confirmed(codeId, 1);
    const response = await noShow(caja, id);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json<ProviderBookingView>()).toMatchObject({
      status: "no_show",
      past: false,
      actions: [],
    });
    expect((await noShow(owner, id)).json()).toMatchObject({
      status: 409,
      code: "already_answered",
      current: "no_show",
    });
  });
});

describe("a till validation on the booking's day (FR-023, FR-024)", () => {
  const validate = async (code: string) => {
    const response = await call(caja, "POST", "/validations", { code });
    expect(response.statusCode, response.body).toBe(201);
    return response.json<ProviderValidationView>();
  };

  it("shows the booking and ties the purchase", async () => {
    const { id: codeId, code } = await liveCodeRow();
    const id = await confirmed(codeId);
    const view = await validate(code);
    expect(view).toMatchObject({
      result: "valid",
      booking: { bookingId: id, date: dayIn(0), time: "19:00" },
    });
    expect(await validationRow(view.validationId)).toMatchObject({ booking_id: id });
    const purchaseId = await register(view.validationId);
    expect(await bookingRow(id)).toEqual({ status: "came", purchase_id: purchaseId });
  });

  it("still ties after «No llegaron» the same day", async () => {
    const { id: codeId, code } = await liveCodeRow();
    const id = await confirmed(codeId, 1);
    expect((await noShow(caja, id)).statusCode).toBe(200);
    const view = await validate(code);
    expect(view.booking).toMatchObject({ bookingId: id });
    await register(view.validationId);
    expect(await bookingRow(id)).toMatchObject({ status: "came" });
  });

  it("shows nothing for a booking on another day, at another business or not confirmed", async () => {
    const { id: codeId, code } = await liveCodeRow();
    await confirmed(codeId, undefined, dayIn(1));
    await aBooking(codeId);
    // Confirmed today at another business: only the business filter leaves it out.
    const elsewhere = await aBooking(codeId, dayIn(0), other);
    const confirm = await call(otherCaja, "POST", `/bookings/${elsewhere}/confirm`);
    expect(confirm.statusCode, confirm.body).toBe(200);
    const view = await validate(code);
    expect(view.booking).toBeNull();
    expect(await validationRow(view.validationId)).toMatchObject({ booking_id: null });
  });
});

describe("the month's count for staff (R4, FR-025)", () => {
  it("counts confirmed bookings past their time this month with no purchase", async () => {
    const counted = await insertBusiness(db, {
      name: "Pelau Pot Woodbrook",
      country: "TT",
      latitude: 10.661,
      longitude: -61.511,
    });
    const pot = await access(counted, "cashier", "after-pot");
    const { id: codeId } = await liveCodeRow();
    const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
    /** A booking at the till's business, confirmed by its Caja unless left pending. */
    const book = async (overAt: string, then: "pending" | "confirmed" | "no_show" | "came") => {
      const id = await aBooking(codeId, dayIn(0), counted);
      if (then !== "pending") {
        const confirm = await call(pot, "POST", `/bookings/${id}/confirm`);
        expect(confirm.statusCode, confirm.body).toBe(200);
      }
      await db.query(
        `UPDATE booking SET answer_by = $2::timestamptz - interval '1 hour', over_at = $2
          WHERE id = $1`,
        [id, overAt],
      );
      if (then === "no_show") {
        expect((await call(pot, "POST", `/bookings/${id}/no-show`)).statusCode).toBe(200);
      }
      if (then === "came") {
        const visited = await call(pot, "POST", `/bookings/${id}/visit`);
        expect(visited.statusCode, visited.body).toBe(201);
        await register(visited.json<ProviderBookingVisit>().validationId, pot);
      }
      return id;
    };
    const { rows } = await db.query<{ start: Date }>(
      `SELECT date_trunc('month', now() AT TIME ZONE $1) AT TIME ZONE $1 AS start`,
      [TZ],
    );
    const lastMonth = new Date(rows[0]!.start.getTime() - 60_000).toISOString();
    // Counted: confirmed and past its time, and «No llegaron».
    await book(hours(-2), "confirmed");
    await book(hours(-3), "no_show");
    // Not counted: before its time, with a purchase, last month, never confirmed.
    await book(hours(2), "confirmed");
    await book(hours(-1), "came");
    await book(lastMonth, "confirmed");
    await book(hours(-2), "pending");

    const staff = (await staffAccount(ctx, db, { passkey: true })).cookie;
    const detail = await adminCall(ctx, staff, "GET", `/businesses/${counted}`);
    expect(detail.statusCode, detail.body).toBe(200);
    expect(detail.json<BusinessDetail>().booking.confirmedWithoutPurchaseThisMonth).toBe(2);
    const quiet = await adminCall(ctx, staff, "GET", `/businesses/${other}`);
    expect(quiet.json<BusinessDetail>().booking.confirmedWithoutPurchaseThisMonth).toBe(0);
  });
});
