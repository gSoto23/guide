import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  GuestBenefits,
  GuestBenefitsBusiness,
  GuestBenefitsMe,
  GuestGuide,
  ProviderValidationView,
} from "@guidesk/contracts";
import { insertBusiness, liveCode } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import {
  addStay,
  copyStayLink,
  crDate,
  exchange,
  guest,
  houseSession,
  publishedGuide,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { addAccess, providerCall } from "./provider-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 031b US1 (T009, T011, T012; FR-003 to FR-005): a demo house and a real one in the same
 * country each see only businesses of their own kind, codes don't cross between the two, and a
 * demo business takes no bookings. Fictional data in Venezuela and Suriname, countries no other
 * test file uses (the files share one database).
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let realTeam: TeamWorkspace;
let demoTeam: TeamWorkspace;
let realHouse: PublishedGuide;
let demoHouse: PublishedGuide;
let realOnlyDemoCountry: PublishedGuide;
let demoOnlyDemoCountry: PublishedGuide;
const ids: Record<string, string> = {};

const CARACAS = { latitude: 10.5, longitude: -66.9 };
const VENEZUELA = { country: "VE", timeZone: "America/Caracas", pin: CARACAS };
const SURINAME = {
  country: "SR",
  timeZone: "America/Paramaribo",
  pin: { latitude: 5.85, longitude: -55.2 },
};

/** Spec 040 FR-H05: a stay session of the house, from whichever team owns it. */
const cookieOf = async (house: PublishedGuide) =>
  (await houseSession(ctx, realTeam, db, house.publicId)) ||
  houseSession(ctx, demoTeam, db, house.publicId);

const list = async (house: PublishedGuide, query = "") => {
  const response = await guest(
    ctx,
    "GET",
    `/api/v1/guest/guides/${house.publicId}/benefits${query}`,
    { cookie: await cookieOf(house) },
  );
  expect(response.statusCode, response.body).toBe(200);
  return (response.json() as GuestBenefits).groups.flatMap((group) =>
    group.businesses.map((item) => item.name),
  );
};

const page = async (house: PublishedGuide, businessId: string) =>
  guest(ctx, "GET", `/api/v1/guest/guides/${house.publicId}/benefits/businesses/${businessId}`, {
    cookie: await cookieOf(house),
  });

async function stayCookie(team: TeamWorkspace, house: PublishedGuide) {
  const stayId = await addStay(ctx, team, house.propertyId, -1, 4);
  const { token } = await copyStayLink(ctx, team, house.propertyId, stayId);
  return { stayId, cookie: (await exchange(ctx, token)).cookie! };
}

async function cashier(businessId: string, prefix: string): Promise<string> {
  const email = uniqueEmail(prefix);
  await addAccess(db, businessId, email, "cashier");
  return signIn(ctx, email);
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  realTeam = await seedTeam(ctx, db, "demoguestreal");
  demoTeam = await seedTeam(ctx, db, "demoguestdemo");
  // As the demo command does: the workspace is a demo one before its houses and stays exist.
  await db.query(`UPDATE workspace SET demo = true WHERE id = $1`, [demoTeam.workspaceId]);
  realHouse = await publishedGuide(ctx, realTeam, { name: "Casa Caracas", place: VENEZUELA });
  demoHouse = await publishedGuide(ctx, demoTeam, {
    name: "Casa Prueba Caracas",
    place: VENEZUELA,
  });
  realOnlyDemoCountry = await publishedGuide(ctx, realTeam, {
    name: "Casa Paramaribo",
    place: SURINAME,
  });
  demoOnlyDemoCountry = await publishedGuide(ctx, demoTeam, {
    name: "Casa Prueba Paramaribo",
    place: SURINAME,
  });
  const near = { country: "VE", ...CARACAS };
  ids.realSoda = await insertBusiness(db, { name: "Arepera Real", ...near });
  ids.realTour = await insertBusiness(db, {
    name: "Tour Real",
    category: "tours",
    country: "VE",
    latitude: 10.9,
    longitude: -66.9,
  });
  ids.demoSoda = await insertBusiness(db, { name: "Arepera Demo", demo: true, ...near });
  ids.demoTour = await insertBusiness(db, {
    name: "Tour Demo",
    category: "tours",
    country: "VE",
    latitude: 10.9,
    longitude: -66.9,
    demo: true,
  });
  ids.demoShopNoPin = await insertBusiness(db, {
    name: "Tienda Demo",
    category: "souvenirs",
    country: "VE",
    latitude: null,
    longitude: null,
    demo: true,
  });
  ids.demoSuriname = await insertBusiness(db, {
    name: "Soda Demo Paramaribo",
    country: "SR",
    ...SURINAME.pin,
    demo: true,
  });
  await db.query(
    `UPDATE business SET booking_enabled = true, booking_whatsapp = '584125550100' WHERE id = $1`,
    [ids.realSoda],
  );
  // A demo business takes bookings without a number (migration 0063): the guide shows the button
  // disabled.
  await db.query(`UPDATE business SET booking_enabled = true WHERE id = $1`, [ids.demoSoda]);
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("guests see only businesses of their house's kind (FR-003)", () => {
  it("lists each kind's businesses at every distance and across the country", async () => {
    for (const query of ["", "?scope=25", "?scope=50", "?scope=100", "?scope=country"]) {
      const real = await list(realHouse, query);
      const demo = await list(demoHouse, query);
      expect(real, query).toContain("Arepera Real");
      expect(demo, query).toContain("Arepera Demo");
      expect(
        real.filter((name) => name.includes("Demo")),
        query,
      ).toEqual([]);
      expect(
        demo.filter((name) => name.includes("Real")),
        query,
      ).toEqual([]);
    }
    expect(await list(demoHouse, "?scope=country")).toContain("Tienda Demo");
    expect(await list(realHouse, "?scope=country")).not.toContain("Tienda Demo");
  });

  it("opens a business page of the house's kind only", async () => {
    expect((await page(realHouse, ids.demoSoda!)).statusCode).toBe(404);
    expect((await page(demoHouse, ids.realSoda!)).statusCode).toBe(404);
    const real = await page(realHouse, ids.realSoda!);
    expect(real.statusCode, real.body).toBe(200);
    expect((real.json() as GuestBenefitsBusiness).booking).toMatchObject({ demo: false });
    const demo = await page(demoHouse, ids.demoSoda!);
    expect(demo.statusCode, demo.body).toBe(200);
    expect((demo.json() as GuestBenefitsBusiness).booking).toMatchObject({ demo: true });
    expect(demo.body).not.toMatch(/wa\.me|whatsapp\.com/);
  });

  it("shows the Benefits card only where the house's kind has offers", async () => {
    const guide = async (house: PublishedGuide) =>
      (
        await guest(ctx, "GET", `/api/v1/guest/guides/${house.publicId}`, {
          cookie: await cookieOf(house),
        })
      ).json() as GuestGuide;
    expect((await guide(realOnlyDemoCountry)).benefits).toBeNull();
    expect((await guide(demoOnlyDemoCountry)).benefits).not.toBeNull();
    const response = await guest(
      ctx,
      "GET",
      `/api/v1/guest/guides/${realOnlyDemoCountry.publicId}/benefits`,
      { cookie: await cookieOf(realOnlyDemoCountry) },
    );
    expect(response.statusCode).toBe(404);
  });

  it("offers and accepts only the house's kind in the missing-purchase sheet", async () => {
    const real = await stayCookie(realTeam, realHouse);
    const me = await guest(ctx, "GET", `/api/v1/guest/benefits/me?publicId=${realHouse.publicId}`, {
      cookie: real.cookie,
    });
    expect(me.statusCode, me.body).toBe(200);
    const names = (me.json() as GuestBenefitsMe).businesses.map((item) => item.name);
    expect(names).toContain("Arepera Real");
    expect(names.filter((name) => name.includes("Demo"))).toEqual([]);
    const report = await guest(ctx, "POST", "/api/v1/guest/benefits/missing-purchases", {
      cookie: real.cookie,
      payload: {
        publicId: realHouse.publicId,
        businessId: ids.demoSoda,
        purchaseDate: crDate(0),
        approxAmountCrc: 5_000,
      },
    });
    expect(report.statusCode, report.body).toBe(422);
    expect(report.body).toContain("business_not_in_network");
  });
});

describe("codes don't cross between demo and real (FR-004)", () => {
  it("answers a code of the other kind as an unknown code, and records nothing about it", async () => {
    const real = await stayCookie(realTeam, realHouse);
    const demo = await stayCookie(demoTeam, demoHouse);
    const realCode = (await liveCode(db, real.stayId))!;
    const demoCode = (await liveCode(db, demo.stayId))!;
    const marks = await db.query<{ demo: boolean }>(
      `SELECT demo FROM benefit_code WHERE stay_id = ANY($1::uuid[]) ORDER BY demo`,
      [[real.stayId, demo.stayId]],
    );
    expect(marks.rows.map((row) => row.demo)).toEqual([false, true]);

    const atReal = await cashier(ids.realSoda!, "caja-real");
    const atDemo = await cashier(ids.demoSoda!, "caja-demo");
    const validate = (cookie: string, businessId: string, code: string) =>
      providerCall(ctx, cookie, "POST", `/businesses/${businessId}/validations`, { code });

    for (const [cookie, businessId, code] of [
      [atReal, ids.realSoda!, demoCode],
      [atDemo, ids.demoSoda!, realCode],
    ] as const) {
      const response = await validate(cookie, businessId, code);
      expect(response.statusCode, response.body).toBe(201);
      const body = response.json<ProviderValidationView>();
      expect(body.result).toBe("unknown");
      expect(body.code).toBeNull();
      const { rows } = await db.query<{
        benefit_code_id: string | null;
        workspace_id: string | null;
      }>(`SELECT benefit_code_id, workspace_id FROM code_validation WHERE id = $1`, [
        body.validationId,
      ]);
      expect(rows[0]).toEqual({ benefit_code_id: null, workspace_id: null });
    }

    for (const [cookie, businessId, code] of [
      [atReal, ids.realSoda!, realCode],
      [atDemo, ids.demoSoda!, demoCode],
    ] as const) {
      const response = await validate(cookie, businessId, code);
      expect(response.statusCode, response.body).toBe(201);
      expect(response.json<ProviderValidationView>().result).toBe("valid");
    }
  });
});

describe("a demo business takes no bookings (FR-005)", () => {
  const book = (cookie: string, house: PublishedGuide, businessId: string) =>
    guest(ctx, "POST", "/api/v1/guest/bookings?lang=es", {
      cookie,
      payload: { publicId: house.publicId, businessId, date: crDate(1), time: "12:00", party: 2 },
    });

  it("answers 409 demo_business with no link, and stores no booking", async () => {
    const demo = await stayCookie(demoTeam, demoHouse);
    const response = await book(demo.cookie, demoHouse, ids.demoSoda!);
    expect(response.statusCode, response.body).toBe(409);
    expect((response.json() as { code: string }).code).toBe("demo_business");
    expect(response.body).not.toMatch(/wa\.me|whatsapp\.com/);
    const { rows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM booking WHERE business_id = $1`,
      [ids.demoSoda],
    );
    expect(rows[0]!.n).toBe(0);
  });

  it("finds no business of the other kind to book", async () => {
    const real = await stayCookie(realTeam, realHouse);
    const demo = await stayCookie(demoTeam, demoHouse);
    expect((await book(real.cookie, realHouse, ids.demoSoda!)).statusCode).toBe(404);
    expect((await book(demo.cookie, demoHouse, ids.realSoda!)).statusCode).toBe(404);
  });
});
