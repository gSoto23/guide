import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  QR_PATH_PATTERN,
  type GuestBenefits,
  type GuestBenefitsBusiness,
  type GuestBenefitsMe,
  type GuestGuide,
} from "@guidesk/contracts";
import { isOpenNow, mapLinks } from "@guidesk/domain";
import type { DbHandle } from "@guidesk/db";
import { qrData } from "../../src/benefits/qr.js";
import { DB_HANDLE } from "../../src/database/database.module.js";
import {
  DAY_HOURS,
  insertBusiness,
  insertNetworkImage,
  insertZone,
  liveCode,
} from "./benefits-helpers.js";
import { aRedemption } from "./audit-helpers.js";
import { systemQuery } from "./helpers.js";
import {
  addStay,
  copyStayLink,
  crDate,
  exchange,
  guest,
  LOCKBOX,
  publishedGuide,
  staySession,
  WIFI_PASSWORD,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp, PORTAL_URL } from "./test-app.js";

/**
 * Guidesk Benefits for guests (spec 028 US2, US3, US4; T028, T036, T047): the guide's Benefits
 * entry, the businesses by distance from the house's pin within its country, one business, network
 * photos and the stay link's code and points. Fictional data in countries no other test file uses
 * (Panama, Guatemala, the Dominican Republic and Belize), since the files share one database.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house: PublishedGuide;
let noPin: PublishedGuide;
let emptyCountry: PublishedGuide;
let busy: PublishedGuide;
const ids: Record<string, string> = {};
const photos: string[] = [];

const HOUSE = { latitude: 8.98, longitude: -79.52 };
const PANAMA = { country: "PA", timeZone: "America/Panama", pin: HOUSE };

/** Spec 040 FR-H05: a session of a future stay at each house, for the guide and Benefits. */
const cookies: Record<string, string> = {};
const FUTURE = 20;

const getGuide = async (publicId: string, cookie = cookies[publicId]) =>
  (
    await guest(ctx, "GET", `/api/v1/guest/guides/${publicId}`, cookie ? { cookie } : {})
  ).json() as GuestGuide;

const list = async (guide: PublishedGuide, query = "") => {
  const response = await guest(
    ctx,
    "GET",
    `/api/v1/guest/guides/${guide.publicId}/benefits${query}`,
    { cookie: cookies[guide.publicId]! },
  );
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as GuestBenefits;
};

const names = (body: GuestBenefits) =>
  body.groups.map((group) => [group.category, group.businesses.map((item) => item.name)]);

beforeAll(async () => {
  // Four properties: a fixed count keeps the second-factor threshold out of the way.
  ctx = await createTestApp(inject("databaseUrl"), {}, { propertyCount: 1 });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "guestbenefits");
  await db.query(`UPDATE workspace SET extra_property_plan = 'business' WHERE id = $1`, [
    team.workspaceId,
  ]);
  await insertZone(db, "prueba-bahia", "Prueba Bahía", "PBX", HOUSE, 5);
  house = await publishedGuide(ctx, team, { name: "Casa Bahía", place: PANAMA });
  noPin = await publishedGuide(ctx, team, { name: "Casa Sin Pin", place: PANAMA });
  await db.query(`UPDATE property SET latitude = NULL, longitude = NULL WHERE id = $1`, [
    noPin.propertyId,
  ]);
  emptyCountry = await publishedGuide(ctx, team, {
    name: "Casa Antigua",
    place: {
      country: "GT",
      timeZone: "America/Guatemala",
      pin: { latitude: 14.56, longitude: -90.73 },
    },
  });
  busy = await publishedGuide(ctx, team, {
    name: "Casa Muchos",
    place: {
      country: "DO",
      timeZone: "America/Santo_Domingo",
      pin: { latitude: 18.47, longitude: -69.9 },
    },
  });

  ids.near = await insertBusiness(db, {
    name: "Soda Cerca",
    country: "PA",
    latitude: 8.981,
    longitude: -79.521,
  });
  // About 30 km north of the house.
  ids.far = await insertBusiness(db, {
    name: "Tours Lejos",
    category: "tours",
    country: "PA",
    latitude: 9.25,
    longitude: -79.52,
    discountBp: 1500,
    conditionEn: null,
  });
  ids.shop = await insertBusiness(db, {
    name: "Souvenirs Sin Pin",
    category: "souvenirs",
    country: "PA",
    hours: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
  });
  const nearby = { country: "PA", latitude: 8.982, longitude: -79.522 };
  ids.out = await insertBusiness(db, { name: "Fuera", status: "out", ...nearby });
  ids.noOffer = await insertBusiness(db, { name: "Sin Oferta", discountBp: null, ...nearby });
  ids.future = await insertBusiness(db, { name: "Futura", offerStartsInDays: 2, ...nearby });
  // Next to the house, but in another country.
  ids.otherCountry = await insertBusiness(db, { ...nearby, name: "Otro País", country: "BZ" });
  const antigua = { country: "GT", latitude: 14.561, longitude: -90.731 };
  await insertBusiness(db, { name: "Antigua Fuera", status: "out", ...antigua });
  await insertBusiness(db, { name: "Antigua Sin Oferta", discountBp: null, ...antigua });

  for (const guide of [house, noPin, emptyCountry, busy]) {
    cookies[guide.publicId] = (await staySession(ctx, team, guide.propertyId, FUTURE)).cookie;
  }
  photos.push(await insertNetworkImage(db, ids.near, 1));
  photos.push(await insertNetworkImage(db, ids.near, 0));
  ids.outPhoto = await insertNetworkImage(db, ids.out, 0);
  ids.activeSouvenirPhoto = await insertNetworkImage(db, null, null);
  await db.query(
    `INSERT INTO souvenir (shop_id, name, points, cost_crc, active, image_id) VALUES
       ($1, 'Taza', 300, 2500, true, $2), ($1, 'Llavero', 100, 900, true, NULL),
       ($1, 'Camiseta', 900, 6000, false, NULL)`,
    [ids.shop, ids.activeSouvenirPhoto],
  );
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("the guide's Benefits entry (FR-009, Q12)", () => {
  it("is null without a pin, and in a country with only out or offerless businesses", async () => {
    expect((await getGuide(noPin.publicId)).benefits).toBeNull();
    expect((await getGuide(emptyCountry.publicId)).benefits).toBeNull();
  });

  it("shows the session stay's own code, active before the stay (FR-003 amended 2026-12-27)", async () => {
    // The stay checks in in 20 days and out 3 days later; the code works 30 days after that.
    expect((await getGuide(house.publicId)).benefits).toMatchObject({
      code: { state: "active", validUntil: crDate(FUTURE + 33) },
    });
  });

  it("is null on the house link without a stay session", async () => {
    expect((await getGuide(house.publicId, "")).benefits).toBeNull();
  });
});

describe("businesses by distance (G4, FR-011 to FR-013)", () => {
  it("lists within 10 km by default, nearest first, in the language, never cached", async () => {
    const response = await guest(
      ctx,
      "GET",
      `/api/v1/guest/guides/${house.publicId}/benefits?lang=en`,
      { cookie: cookies[house.publicId]! },
    );
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    const body = response.json() as GuestBenefits;
    expect(body).toMatchObject({
      scope: 10,
      category: null,
      page: 1,
      hasMore: false,
      nextRadius: 25,
    });
    expect(names(body)).toEqual([["food", ["Soda Cerca"]]]);
    const near = body.groups[0]!.businesses[0]!;
    expect(body.groups[0]!.total).toBe(1);
    expect(near).toMatchObject({
      id: ids.near,
      category: "food",
      offer: { text: "10% off", condition: "Dine-in only" },
      // Spec 036b FR-013: both variants and the large one's size, for `srcset`.
      photo: {
        url: `/api/v1/guest/media/network/${photos[1]}/large`,
        smallUrl: `/api/v1/guest/media/network/${photos[1]}/small`,
        width: 1600,
        height: 1200,
        alt: "Soda Cerca",
      },
    });
    expect(near.distanceMeters).toBeGreaterThan(100);
    expect(near.distanceMeters).toBeLessThan(200);
  });

  it("widens to 50 km and to the whole country, where businesses without a pin come last", async () => {
    expect(names(await list(house, "?scope=25"))).toEqual([["food", ["Soda Cerca"]]]);
    const fifty = await list(house, "?scope=50");
    expect(names(fifty)).toEqual([
      ["food", ["Soda Cerca"]],
      ["tours", ["Tours Lejos"]],
    ]);
    expect(fifty.nextRadius).toBe(100);
    const far = fifty.groups[1]!.businesses[0]!;
    expect(far.distanceMeters).toBeGreaterThan(29_000);
    expect(far.distanceMeters).toBeLessThan(31_000);
    // No English condition: the Spanish one is shown, and Spanish is the default.
    expect(far.offer).toEqual({ text: "15 % de descuento", condition: "En consumo en el local" });
    const country = await list(house, "?scope=country");
    expect(names(country)).toEqual([
      ["food", ["Soda Cerca"]],
      ["tours", ["Tours Lejos"]],
      ["souvenirs", ["Souvenirs Sin Pin"]],
    ]);
    expect(country.nextRadius).toBeNull();
    expect(country.groups[2]!.businesses[0]).toMatchObject({ distanceMeters: null, photo: null });
  });

  it("answers an empty distance with the next one, never an error", async () => {
    const body = await list(house, "?scope=10&category=tours");
    expect(body).toMatchObject({ groups: [], category: "tours", nextRadius: 25, hasMore: false });
    expect((await list(house, "?scope=100&category=tours")).groups).toHaveLength(1);
  });

  it("refuses chips it does not offer", async () => {
    for (const query of ["?scope=15", "?scope=all", "?category=bars", "?page=0", "?page=x"]) {
      const response = await guest(
        ctx,
        "GET",
        `/api/v1/guest/guides/${house.publicId}/benefits${query}`,
        { cookie: cookies[house.publicId]! },
      );
      expect(response.statusCode, query).toBe(422);
    }
  });

  it("shows six per category under «Todos» and pages of 24 in one, in a fixed number of queries", async () => {
    const handle = ctx.app.get<DbHandle>(DB_HANDLE);
    const original = handle.pool.query.bind(handle.pool);
    let count = 0;
    handle.pool.query = ((...args: Parameters<typeof original>) => {
      count++;
      return original(...args);
    }) as typeof handle.pool.query;
    const countFor = async () => {
      count = 0;
      await list(busy);
      return count;
    };
    try {
      await insertBusiness(db, {
        name: "Colmado 00",
        country: "DO",
        latitude: 18.47,
        longitude: -69.9,
      });
      const one = await countFor();
      for (let i = 1; i < 50; i++) {
        const id = await insertBusiness(db, {
          name: `Colmado ${String(i).padStart(2, "0")}`,
          country: "DO",
          latitude: 18.47 + i / 10_000,
          longitude: -69.9,
        });
        await insertNetworkImage(db, id, 0);
      }
      expect(await countFor()).toBe(one);
      // Rate limit, guide, the stay session, place, businesses with offers, photos and the
      // session stay's code (spec 040 FR-H05, FR-H09).
      expect(one).toBeLessThanOrEqual(7);
    } finally {
      handle.pool.query = original;
    }
    const all = await list(busy);
    expect(all.groups).toHaveLength(1);
    expect(all.groups[0]!.total).toBe(50);
    expect(all.groups[0]!.businesses.map((item) => item.name)).toEqual(
      ["00", "01", "02", "03", "04", "05"].map((n) => `Colmado ${n}`),
    );
    const first = await list(busy, "?category=food");
    expect(first.groups[0]!.businesses).toHaveLength(24);
    expect(first.hasMore).toBe(true);
    const third = await list(busy, "?category=food&page=3");
    expect(third.groups[0]!.businesses.map((item) => item.name)).toEqual([
      "Colmado 48",
      "Colmado 49",
    ]);
    expect(third).toMatchObject({ page: 3, hasMore: false });
  });

  it("is not found without a pin or without businesses in the country", async () => {
    for (const guide of [noPin, emptyCountry]) {
      const response = await guest(ctx, "GET", `/api/v1/guest/guides/${guide.publicId}/benefits`, {
        cookie: cookies[guide.publicId]!,
      });
      expect(response.statusCode).toBe(404);
    }
  });
});

describe("one business (G5, FR-014 to FR-016)", () => {
  const detail = (guide: PublishedGuide, businessId: string, lang = "es") =>
    guest(
      ctx,
      "GET",
      `/api/v1/guest/guides/${guide.publicId}/benefits/businesses/${businessId}?lang=${lang}`,
      { cookie: cookies[guide.publicId]! },
    );

  it("gives the photos in order, hours, open now, address, links and no souvenirs for food", async () => {
    const response = await detail(house, ids.near!);
    expect(response.statusCode, response.body).toBe(200);
    const body = response.json() as GuestBenefitsBusiness;
    expect(body.photos.map((photo) => photo.url)).toEqual([
      `/api/v1/guest/media/network/${photos[1]}/large`,
      `/api/v1/guest/media/network/${photos[0]}/large`,
    ]);
    expect(body.photos[0]).toEqual({
      url: `/api/v1/guest/media/network/${photos[1]}/large`,
      smallUrl: `/api/v1/guest/media/network/${photos[1]}/small`,
      width: 1600,
      height: 1200,
      alt: "Soda Cerca",
    });
    expect(body.hours).toEqual(DAY_HOURS);
    expect(body.openNow).toBe(isOpenNow(DAY_HOURS as never, PANAMA.timeZone, new Date()));
    // Spec 036b FR-017: every day the same, so one group; the next change on the house's clock.
    expect(body.hoursSummary?.groups).toEqual([
      {
        days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
        ranges: [{ open: "08:00", close: "20:00" }],
      },
    ]);
    expect(body.hoursSummary?.next).toEqual({
      kind: body.openNow ? "closes" : "opens",
      day: expect.stringMatching(/^(today|tomorrow)$/),
      time: body.openNow ? "20:00" : "08:00",
    });
    // The written address is printed from a Costa Rica distrito; this business has none.
    expect(body.address).toBeNull();
    expect(body.addressLines).toEqual([]);
    expect(body.distanceMeters).toBeGreaterThan(100);
    expect(body.pin).toEqual({ latitude: 8.981, longitude: -79.521 });
    // Spec 038 FR-001, FR-002: the three map apps, with the business's pin and name only.
    expect(body.map).toEqual(mapLinks({ latitude: 8.981, longitude: -79.521 }, null, body.name));
    // Spec 040 FR-B01: the map links are in `map` only.
    expect(body.links).toEqual({ instagram: "https://instagram.com/prueba", tiktok: null });
    expect(body.souvenirs).toBeNull();
    expect(body.code).toMatchObject({ state: "active", validUntil: crDate(FUTURE + 33) });
  });

  it("prints a Costa Rica address on its lines (spec 036b FR-017)", async () => {
    await db.query(
      `UPDATE business SET district_code = '10101', address_line1 = 'Calle Ficticia 45' WHERE id = $1`,
      [ids.near!],
    );
    try {
      const body = (await detail(house, ids.near!)).json() as GuestBenefitsBusiness;
      expect(body.addressLines).toEqual(["Calle Ficticia 45", "Carmen, San José, San José"]);
      expect(body.address).toBe("Calle Ficticia 45; Carmen, San José, San José");
    } finally {
      await db.query(
        `UPDATE business SET district_code = NULL, address_line1 = NULL WHERE id = $1`,
        [ids.near!],
      );
    }
  });

  it("lists only a shop's active souvenirs, cheapest first, and no open-now without hours", async () => {
    const body = (await detail(house, ids.shop!)).json() as GuestBenefitsBusiness;
    expect(body.openNow).toBeNull();
    expect(body.hoursSummary).toBeNull();
    expect(body.souvenirs).toEqual([
      expect.objectContaining({ name: "Llavero", points: 100, photo: null }),
      expect.objectContaining({
        name: "Taza",
        points: 300,
        photo: {
          url: `/api/v1/guest/media/network/${ids.activeSouvenirPhoto}/large`,
          smallUrl: `/api/v1/guest/media/network/${ids.activeSouvenirPhoto}/small`,
          width: 1600,
          height: 1200,
          alt: "Taza",
        },
      }),
    ]);
  });

  it("is not found when out, offerless, not started, in another country or without a pin", async () => {
    for (const businessId of [ids.out, ids.noOffer, ids.future, ids.otherCountry]) {
      expect((await detail(house, businessId!)).statusCode).toBe(404);
    }
    expect((await detail(noPin, ids.near!)).statusCode).toBe(404);
    expect((await detail(house, "not-a-uuid")).statusCode).toBe(404);
  });
});

describe("network photos (research R10)", () => {
  it("redirects to a signed URL for a network business's or souvenir's photo", async () => {
    for (const imageId of [photos[0], ids.activeSouvenirPhoto]) {
      const response = await guest(ctx, "GET", `/api/v1/guest/media/network/${imageId}/small`);
      expect(response.statusCode, response.body).toBe(302);
      expect(response.headers.location).toBeTruthy();
    }
  });

  it("is not found for an out business's photo, a bad variant or a bad id", async () => {
    const urls = [
      `/api/v1/guest/media/network/${ids.outPhoto}/small`,
      `/api/v1/guest/media/network/${photos[0]}/original`,
      `/api/v1/guest/media/network/nope/small`,
    ];
    for (const url of urls) expect((await guest(ctx, "GET", url)).statusCode).toBe(404);
  });
});

describe("codes on the stay link (research R9, FR-017, spec 040 FR-H09)", () => {
  let stayId: string;
  let cookie: string;

  it("shows the session stay's own code with a QR in the guide", async () => {
    stayId = await addStay(ctx, team, house.propertyId, 0);
    const code = await liveCode(db, stayId);
    expect(code).toMatch(/^PBX-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/);
    const { token } = await copyStayLink(ctx, team, house.propertyId, stayId);
    cookie = (await exchange(ctx, token)).cookie!;
    const guide = await getGuide(house.publicId, cookie);
    const shown = guide.benefits?.code;
    expect(shown).toMatchObject({ state: "active", code, validUntil: crDate(33) });
    if (shown?.state !== "active") throw new Error("expected an active code");
    expect(shown.qr.path).toMatch(QR_PATH_PATTERN);
    expect(shown.qr).toEqual(qrData(`${PORTAL_URL}/v/${code}`));
  });

  it("never carries access codes, points or reports in the guide or Benefits (AC-SEC-001)", async () => {
    const bodies = [
      (await guest(ctx, "GET", `/api/v1/guest/guides/${house.publicId}`, { cookie })).body,
      (await guest(ctx, "GET", `/api/v1/guest/guides/${house.publicId}/benefits`, { cookie })).body,
      (
        await guest(
          ctx,
          "GET",
          `/api/v1/guest/guides/${house.publicId}/benefits/businesses/${ids.near}`,
          { cookie },
        )
      ).body,
    ];
    for (const body of bodies) {
      expect(body).not.toContain(LOCKBOX);
      expect(body).not.toContain(WIFI_PASSWORD);
      expect(body).not.toContain("balance");
      expect(body).not.toContain("canReport");
    }
  });

  it("gives the stay link its own code, points newest first and the nearest businesses", async () => {
    const { rows } = await db.query<{ id: string; workspace_id: string }>(
      `SELECT id, workspace_id FROM benefit_code WHERE stay_id = $1`,
      [stayId],
    );
    const codeRow = rows[0]!;
    await db.query(
      `INSERT INTO points_entry (workspace_id, benefit_code_id, points, source, created_at) VALUES
         ($1, $2, 120, 'purchase', now() - interval '2 hours'),
         ($1, $2, 80, 'purchase', now() - interval '1 hour'),
         ($1, $2, -100, 'redemption', now())`,
      [codeRow.workspace_id, codeRow.id],
    );
    const response = await guest(
      ctx,
      "GET",
      `/api/v1/guest/benefits/me?publicId=${house.publicId}`,
      { cookie },
    );
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const me = response.json() as GuestBenefitsMe;
    expect(me.code).toMatchObject({ state: "active", code: await liveCode(db, stayId) });
    expect(me.points.balance).toBe(100);
    expect(me.points.entries.map((entry) => [entry.kind, entry.points])).toEqual([
      ["redemption", -100],
      ["purchase", 80],
      ["purchase", 120],
    ]);
    expect(me.points.entries[0]).toMatchObject({ businessName: null, amountCrc: null });
    expect(me.canReport).toBe(true);
    // The whole country's network, nearest first, businesses without a pin last.
    expect(me.businesses.map((item) => item.name)).toEqual([
      "Soda Cerca",
      "Tours Lejos",
      "Souvenirs Sin Pin",
    ]);
  });

  it("names the business and the total of a registered purchase and its correction (spec 029 FR-038)", async () => {
    // A business already out of the network, so the lists above stay the same; the purchase
    // triggers copy the offer and write the ledger exactly as a cashier's purchase would.
    const { rows: codes } = await db.query<{ id: string; code: string; workspace_id: string }>(
      `SELECT id, code, workspace_id FROM benefit_code WHERE stay_id = $1`,
      [stayId],
    );
    const codeRow = codes[0]!;
    const { rows } = await db.query<{ access: string; offer: string }>(
      `WITH a AS (
         INSERT INTO business_access (business_id, email, role)
         VALUES ($1, 'caja-mis-puntos@example.com', 'cashier') RETURNING id)
       SELECT a.id AS access, o.id AS offer FROM a, business_offer o WHERE o.business_id = $1`,
      [ids.out],
    );
    const { access, offer } = rows[0]!;
    const { rows: validations } = await db.query<{ id: string }>(
      `INSERT INTO code_validation (business_id, business_access_id, result, code, benefit_code_id,
         workspace_id, offer_id)
       VALUES ($1, $2, 'valid', $3, $4, $5, $6) RETURNING id`,
      [ids.out, access, codeRow.code, codeRow.id, codeRow.workspace_id, offer],
    );
    const validationId = validations[0]!.id;
    const { rows: photos } = await db.query<{ id: string }>(
      `INSERT INTO invoice_photo (id, business_id, validation_id, business_access_id, declared_type,
         declared_size, upload_key)
       VALUES (gen_random_uuid(), $1, $2, $3, 'image/jpeg', 1000, $4) RETURNING id`,
      [ids.out, validationId, access, `uploads/${ids.out}/${randomUUID()}`],
    );
    const { rows: purchases } = await db.query<{ id: string }>(
      `INSERT INTO purchase (business_id, validation_id, send_id, total_crc, invoice_photo_id,
         latitude, longitude, accuracy_m, device_time, registered_by)
       VALUES ($1, $2, gen_random_uuid(), 18000, $3, 9.93, -84.08, 10, now(), $4) RETURNING id`,
      [ids.out, validationId, photos[0]!.id, access],
    );
    await db.query(`UPDATE purchase SET total_crc = 21000 WHERE id = $1`, [purchases[0]!.id]);

    const response = await guest(
      ctx,
      "GET",
      `/api/v1/guest/benefits/me?publicId=${house.publicId}`,
      { cookie },
    );
    const me = response.json() as GuestBenefitsMe;
    expect(me.points.balance).toBe(121);
    expect(me.points.entries.slice(0, 2)).toMatchObject([
      { kind: "correction", points: 3, businessName: "Fuera", amountCrc: null },
      { kind: "purchase", points: 18, businessName: "Fuera", amountCrc: 21_000 },
    ]);
    expect(me.points.entries.at(-1)).toMatchObject({ businessName: null, amountCrc: null });
  });

  it("shows a redemption Guidesk reversed as a «reversal» named by the shop (spec 033b FR-008)", async () => {
    const { rows: codes } = await db.query<{ id: string; code: string; workspace_id: string }>(
      `SELECT id, code, workspace_id FROM benefit_code WHERE stay_id = $1`,
      [stayId],
    );
    const { rows: tills } = await db.query<{ access: string; offer: string }>(
      `SELECT a.id AS access, o.id AS offer FROM business_access a, business_offer o
        WHERE a.business_id = $1 AND o.business_id = $1 AND a.role = 'cashier' LIMIT 1`,
      [ids.out],
    );
    const pool = new pg.Pool({ connectionString: inject("databaseUrl"), max: 1 });
    try {
      const redemptionId = await aRedemption(
        pool,
        { businessId: ids.out!, accessId: tills[0]!.access, offerId: tills[0]!.offer },
        { codeId: codes[0]!.id, code: codes[0]!.code, workspaceId: codes[0]!.workspace_id },
        5,
        2_000,
      );
      await db.query(
        `INSERT INTO redemption_reversal (redemption_id, reason) VALUES ($1, 'Error de caja')`,
        [redemptionId],
      );
    } finally {
      await pool.end();
    }
    const me = (
      await guest(ctx, "GET", `/api/v1/guest/benefits/me?publicId=${house.publicId}`, { cookie })
    ).json() as GuestBenefitsMe;
    expect(me.points.balance).toBe(121);
    expect(me.points.entries.slice(0, 2)).toMatchObject([
      { kind: "reversal", points: 5, businessName: "Fuera", amountCrc: null },
      { kind: "redemption", points: -5, businessName: "Fuera", amountCrc: null },
    ]);
  });

  it("keeps the code, points and reports 30 days after checkout, then closes (ADR-0017)", async () => {
    await db.query(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
      crDate(-6),
      crDate(-2),
      stayId,
    ]);
    const me = (
      await guest(ctx, "GET", `/api/v1/guest/benefits/me?publicId=${house.publicId}`, { cookie })
    ).json() as GuestBenefitsMe;
    expect(me.code).toMatchObject({ state: "active", validUntil: crDate(28) });
    expect(me.canReport).toBe(true);
    // The stay window closed: the house and its Benefits, nothing else of the guide.
    const after = await getGuide(house.publicId, cookie);
    expect(after.access).toBe("benefits");
    expect(after.benefits).toMatchObject({ code: { state: "active", validUntil: crDate(28) } });
    expect(after.blocks).toEqual([]);
    expect(after.lockedFields).toEqual([]);

    // Day 31 after checkout: Benefits close too, and the session sees the house only.
    await db.query(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
      crDate(-35),
      crDate(-31),
      stayId,
    ]);
    const closed = await guest(ctx, "GET", `/api/v1/guest/benefits/me?publicId=${house.publicId}`, {
      cookie,
    });
    expect(closed.statusCode).toBe(403);
    expect((await getGuide(house.publicId, cookie)).access).toBe("house");
  });

  it("answers 401 without a guest cookie and 403 for another guide's session", async () => {
    const without = await guest(ctx, "GET", `/api/v1/guest/benefits/me?publicId=${house.publicId}`);
    expect(without.statusCode).toBe(401);
    const other = await guest(ctx, "GET", `/api/v1/guest/benefits/me?publicId=${noPin.publicId}`, {
      cookie,
    });
    expect(other.statusCode).toBe(403);
    expect((other.json() as { code: string }).code).toBe("not_stay_link");
  });
});
