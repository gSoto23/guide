import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  QR_PATH_PATTERN,
  type GuestBenefits,
  type GuestBenefitsBusiness,
  type GuestBenefitsMe,
  type GuestGuide,
} from "@guidesk/contracts";
import { googleMapsUrl, isOpenNow } from "@guidesk/domain";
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
import { systemQuery } from "./helpers.js";
import {
  addStay,
  copyStayLink,
  crDate,
  exchange,
  guest,
  LOCKBOX,
  publishedGuide,
  WIFI_PASSWORD,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp, PORTAL_URL } from "./test-app.js";

/**
 * Guidesk Benefits for guests (spec 028 US2, US3, US4; T028, T036, T047): the guide's Benefits
 * entry, the zone's list, one business, network photos and the stay link's code and points.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let inZone: PublishedGuide;
let noZone: PublishedGuide;
let emptyZone: PublishedGuide;
const ids: Record<string, string> = {};
const photos: string[] = [];

const HOUSE = { latitude: 9.99, longitude: -83.03 };

const getGuide = async (publicId: string) =>
  (await guest(ctx, "GET", `/api/v1/guest/guides/${publicId}`)).json() as GuestGuide;

beforeAll(async () => {
  // Three properties: a fixed count keeps the second-factor threshold out of the way.
  ctx = await createTestApp(inject("databaseUrl"), {}, { propertyCount: 1 });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "guestbenefits");
  await db.query(`UPDATE workspace SET plan = 'business' WHERE id = $1`, [team.workspaceId]);
  await insertZone(db, "prueba-limon", "Prueba Limón", "PL", ["70101", "70102"]);
  await insertZone(db, "prueba-heredia", "Prueba Heredia", "PH", ["40101"]);
  await insertZone(db, "prueba-cartago", "Prueba Cartago", "PC", ["30101"]);
  inZone = await publishedGuide(ctx, team, { name: "Casa Limón", districtCode: "70101" });
  noZone = await publishedGuide(ctx, team, { name: "Casa Sámara" });
  emptyZone = await publishedGuide(ctx, team, { name: "Casa Heredia", districtCode: "40101" });
  await db.query(`UPDATE property SET latitude = $1, longitude = $2 WHERE id = $3`, [
    HOUSE.latitude,
    HOUSE.longitude,
    inZone.propertyId,
  ]);

  ids.near = await insertBusiness(db, {
    name: "Soda Cerca",
    districtCode: "70101",
    latitude: 9.991,
    longitude: -83.031,
  });
  ids.far = await insertBusiness(db, {
    name: "Tours Lejos",
    category: "tours",
    districtCode: "70102",
    latitude: 9.9,
    longitude: -83.1,
    discountBp: 1500,
    conditionEn: null,
  });
  ids.shop = await insertBusiness(db, {
    name: "Souvenirs Sin Pin",
    category: "souvenirs",
    districtCode: "70101",
    hours: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
  });
  ids.out = await insertBusiness(db, { name: "Fuera", districtCode: "70101", status: "out" });
  ids.noOffer = await insertBusiness(db, {
    name: "Sin Oferta",
    districtCode: "70101",
    discountBp: null,
  });
  ids.future = await insertBusiness(db, {
    name: "Futura",
    districtCode: "70101",
    offerStartsInDays: 2,
  });
  ids.otherZone = await insertBusiness(db, { name: "Otra Zona", districtCode: "30101" });
  await insertBusiness(db, { name: "Heredia Fuera", districtCode: "40101", status: "out" });
  await insertBusiness(db, { name: "Heredia Sin Oferta", districtCode: "40101", discountBp: null });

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
  it("is null without a zone, and in a zone with only out or offerless businesses", async () => {
    expect((await getGuide(noZone.publicId)).benefits).toBeNull();
    expect((await getGuide(emptyZone.publicId)).benefits).toBeNull();
  });

  it("names the zone and shows no code outside a stay", async () => {
    expect((await getGuide(inZone.publicId)).benefits).toEqual({
      zoneName: "Prueba Limón",
      propertyLinkCode: { state: "none" },
    });
  });
});

describe("the zone's businesses (G4, FR-011 to FR-013)", () => {
  it("lists in-network businesses with a current offer, nearest first, in the language", async () => {
    const response = await guest(
      ctx,
      "GET",
      `/api/v1/guest/guides/${inZone.publicId}/benefits?lang=en`,
    );
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers["cache-control"]).toBe(
      "public, max-age=0, s-maxage=60, stale-if-error=86400",
    );
    const body = response.json() as GuestBenefits;
    expect(body.zoneName).toBe("Prueba Limón");
    expect(body.businesses.map((item) => item.name)).toEqual([
      "Soda Cerca",
      "Tours Lejos",
      "Souvenirs Sin Pin",
    ]);
    const [near, far, shop] = body.businesses;
    expect(near).toMatchObject({
      id: ids.near,
      category: "food",
      offer: { text: "10% off", condition: "Dine-in only" },
      photo: { url: `/api/v1/guest/media/network/${photos[1]}/small`, alt: "Soda Cerca" },
    });
    expect(near!.distanceMeters).toBeGreaterThan(0);
    expect(near!.distanceMeters!).toBeLessThan(far!.distanceMeters!);
    // No English condition: the Spanish one is shown.
    expect(far!.offer).toEqual({ text: "15% off", condition: "En consumo en el local" });
    expect(shop).toMatchObject({ distanceMeters: null, photo: null });
  });

  it("writes the offer in Spanish by default", async () => {
    const body = (
      await guest(ctx, "GET", `/api/v1/guest/guides/${inZone.publicId}/benefits`)
    ).json() as GuestBenefits;
    expect(body.businesses[0]!.offer).toEqual({
      text: "10 % de descuento",
      condition: "En consumo en el local",
    });
  });

  it("loads businesses, offers and photos in a fixed number of queries (plan: no N+1)", async () => {
    const handle = ctx.app.get<DbHandle>(DB_HANDLE);
    const original = handle.pool.query.bind(handle.pool);
    let count = 0;
    handle.pool.query = ((...args: Parameters<typeof original>) => {
      count++;
      return original(...args);
    }) as typeof handle.pool.query;
    const countFor = async () => {
      count = 0;
      const response = await guest(
        ctx,
        "GET",
        `/api/v1/guest/guides/${emptyZone.publicId}/benefits`,
      );
      expect(response.statusCode, response.body).toBe(200);
      return count;
    };
    try {
      await insertBusiness(db, { name: "Heredia Uno", districtCode: "40101" });
      const one = await countFor();
      for (let i = 0; i < 49; i++) {
        const id = await insertBusiness(db, { name: `Heredia ${i}`, districtCode: "40101" });
        await insertNetworkImage(db, id, 0);
      }
      expect(await countFor()).toBe(one);
      // Rate limit, guide, place, businesses with offers, photos and the current stay.
      expect(one).toBeLessThanOrEqual(6);
    } finally {
      handle.pool.query = original;
      await db.query(`UPDATE business SET status = 'out' WHERE district_code = '40101'`);
    }
  });

  it("is not found without a zone or without businesses", async () => {
    for (const guide of [noZone, emptyZone]) {
      const response = await guest(ctx, "GET", `/api/v1/guest/guides/${guide.publicId}/benefits`);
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
    );

  it("gives the photos in order, hours, open now, address, links and no souvenirs for food", async () => {
    const response = await detail(inZone, ids.near!);
    expect(response.statusCode, response.body).toBe(200);
    const body = response.json() as GuestBenefitsBusiness;
    expect(body.photos.map((photo) => photo.url)).toEqual([
      `/api/v1/guest/media/network/${photos[1]}/large`,
      `/api/v1/guest/media/network/${photos[0]}/large`,
    ]);
    expect(body.hours).toEqual(DAY_HOURS);
    expect(body.openNow).toBe(isOpenNow(DAY_HOURS as never, "America/Costa_Rica", new Date()));
    expect(body.address).toContain("Limón");
    expect(body.pin).toEqual({ latitude: 9.991, longitude: -83.031 });
    expect(body.links).toEqual({
      instagram: "https://instagram.com/prueba",
      tiktok: null,
      directions: googleMapsUrl({ latitude: 9.991, longitude: -83.031 }),
    });
    expect(body.souvenirs).toBeNull();
    expect(body.propertyLinkCode).toEqual({ state: "none" });
  });

  it("lists only a shop's active souvenirs, cheapest first, and no open-now without hours", async () => {
    const body = (await detail(inZone, ids.shop!)).json() as GuestBenefitsBusiness;
    expect(body.openNow).toBeNull();
    expect(body.souvenirs).toEqual([
      expect.objectContaining({ name: "Llavero", points: 100, photo: null }),
      expect.objectContaining({
        name: "Taza",
        points: 300,
        photo: {
          url: `/api/v1/guest/media/network/${ids.activeSouvenirPhoto}/small`,
          alt: "Taza",
        },
      }),
    ]);
  });

  it("is not found when out, offerless, not started, in another zone or without Benefits", async () => {
    for (const businessId of [ids.out, ids.noOffer, ids.future, ids.otherZone]) {
      expect((await detail(inZone, businessId!)).statusCode).toBe(404);
    }
    expect((await detail(noZone, ids.near!)).statusCode).toBe(404);
    expect((await detail(inZone, "not-a-uuid")).statusCode).toBe(404);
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

describe("codes on the property link and the stay link (research R9, FR-017)", () => {
  let stayId: string;
  let cookie: string;

  it("shows the current stay's code with a QR on the property link", async () => {
    stayId = await addStay(ctx, team, inZone.propertyId, 0);
    const code = await liveCode(db, stayId);
    expect(code).toMatch(/^PL-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/);
    const guide = await getGuide(inZone.publicId);
    const shown = guide.benefits?.propertyLinkCode;
    expect(shown).toMatchObject({ state: "active", code, validUntil: crDate(3) });
    if (shown?.state !== "active") throw new Error("expected an active code");
    expect(shown.qr.path).toMatch(QR_PATH_PATTERN);
    expect(shown.qr).toEqual(qrData(`${PORTAL_URL}/v/${code}`));
  });

  it("never carries access codes, points or reports on the property link (AC-SEC-001)", async () => {
    const bodies = [
      (await guest(ctx, "GET", `/api/v1/guest/guides/${inZone.publicId}`)).body,
      (await guest(ctx, "GET", `/api/v1/guest/guides/${inZone.publicId}/benefits`)).body,
      (
        await guest(
          ctx,
          "GET",
          `/api/v1/guest/guides/${inZone.publicId}/benefits/businesses/${ids.near}`,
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

  it("gives the stay link its own code, points newest first and the zone's businesses", async () => {
    const { token } = await copyStayLink(ctx, team, inZone.propertyId, stayId);
    cookie = (await exchange(ctx, token)).cookie!;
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
      `/api/v1/guest/benefits/me?publicId=${inZone.publicId}`,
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
    expect(me.businesses.map((item) => item.name).sort()).toEqual([
      "Soda Cerca",
      "Souvenirs Sin Pin",
      "Tours Lejos",
    ]);
  });

  it("still shows an expired code to its stay link, with no way to report", async () => {
    await db.query(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
      crDate(-6),
      crDate(-2),
      stayId,
    ]);
    const me = (
      await guest(ctx, "GET", `/api/v1/guest/benefits/me?publicId=${inZone.publicId}`, { cookie })
    ).json() as GuestBenefitsMe;
    expect(me.code).toEqual({ state: "expired", validUntil: crDate(-2) });
    expect(me.canReport).toBe(false);
    // The property link no longer shows it.
    expect((await getGuide(inZone.publicId)).benefits?.propertyLinkCode).toEqual({
      state: "none",
    });
  });

  it("answers 401 without a guest cookie and 403 for another guide's session", async () => {
    const without = await guest(
      ctx,
      "GET",
      `/api/v1/guest/benefits/me?publicId=${inZone.publicId}`,
    );
    expect(without.statusCode).toBe(401);
    const other = await guest(ctx, "GET", `/api/v1/guest/benefits/me?publicId=${noZone.publicId}`, {
      cookie,
    });
    expect(other.statusCode).toBe(403);
    expect((other.json() as { code: string }).code).toBe("not_stay_link");
  });
});
