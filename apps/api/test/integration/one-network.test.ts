import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { BusinessList, GuestBenefits, ProviderValidationView } from "@guidesk/contracts";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { insertBusiness, liveCode } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import {
  addStay,
  guest,
  houseSession,
  publishedGuide,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { addAccess, providerCall } from "./provider-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 039 US1 (T019, T020; FR-001 to FR-003, SC-002): one network. Two accounts' houses in the
 * same country list the same businesses, the ones admin's «Comercios» lists there; a business
 * validates a code from either account; and staff have no demo route or flag. Fictional data in
 * Suriname, a country no other test file uses (the files share one database).
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
const teams: TeamWorkspace[] = [];
const houses: PublishedGuide[] = [];
const ids: Record<string, string> = {};

const PARAMARIBO = { latitude: 5.85, longitude: -55.2 };
const SURINAME = { country: "SR", timeZone: "America/Paramaribo", pin: PARAMARIBO };

/** Benefits as a guest of `house` sees them; the list needs a stay session (spec 040 FR-H05). */
async function listed(house: PublishedGuide, team: TeamWorkspace): Promise<string[]> {
  const cookie = await houseSession(ctx, team, db, house.publicId);
  const response = await guest(
    ctx,
    "GET",
    `/api/v1/guest/guides/${house.publicId}/benefits?scope=country`,
    { cookie },
  );
  expect(response.statusCode, response.body).toBe(200);
  return (response.json() as GuestBenefits).groups
    .flatMap((group) => group.businesses.map((item) => item.id))
    .sort();
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  for (const [index, prefix] of ["unaredpri", "unaredseg"].entries()) {
    const team = await seedTeam(ctx, db, prefix);
    teams.push(team);
    houses.push(
      await publishedGuide(ctx, team, { name: `Casa Paramaribo ${index + 1}`, place: SURINAME }),
    );
  }
  ids.soda = await insertBusiness(db, { name: "Soda Una Red", country: "SR", ...PARAMARIBO });
  ids.tour = await insertBusiness(db, {
    name: "Tour Una Red",
    category: "tours",
    country: "SR",
    latitude: 5.95,
    longitude: -55.2,
  });
  ids.shop = await insertBusiness(db, {
    name: "Tienda Una Red",
    category: "souvenirs",
    country: "SR",
    latitude: null,
    longitude: null,
  });
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("one network for every house (spec 039 FR-003)", () => {
  it("lists for each house the businesses admin's «Comercios» lists in its country (SC-002)", async () => {
    const staff = await staffAccount(ctx, db, { passkey: true });
    const admin = (await adminCall(ctx, staff.cookie, "GET", "/businesses")).json<BusinessList>();
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM business WHERE country = 'SR' AND status IN ('active', 'warned')`,
    );
    const inCountry = new Set(rows.map((row) => row.id));
    const adminSr = admin.items
      .filter((item) => inCountry.has(item.id))
      .map((item) => item.id)
      .sort();
    expect(adminSr).toEqual([ids.soda!, ids.tour!, ids.shop!].sort());
    for (const [index, house] of houses.entries()) {
      expect(await listed(house, teams[index]!)).toEqual(adminSr);
    }
  });

  it("validates a code from either account at the same business", async () => {
    const email = uniqueEmail("caja-una-red");
    await addAccess(db, ids.soda!, email, "cashier");
    const cookie = await signIn(ctx, email);
    for (const [index, team] of teams.entries()) {
      const stayId = await addStay(ctx, team, houses[index]!.propertyId, -1, 4);
      const code = (await liveCode(db, stayId))!;
      const response = await providerCall(
        ctx,
        cookie,
        "POST",
        `/businesses/${ids.soda}/validations`,
        { code },
      );
      expect(response.statusCode, response.body).toBe(201);
      expect(response.json<ProviderValidationView>().result).toBe("valid");
    }
  });

  it("has no route that makes a demo account, and no demo flag for staff (FR-001, FR-002)", async () => {
    const staff = await staffAccount(ctx, db, { passkey: true });
    const made = await adminCall(ctx, staff.cookie, "POST", "/accounts/demo", {
      email: uniqueEmail("sin-demo"),
    });
    expect(made.statusCode).toBe(404);
    const me = await adminCall(ctx, staff.cookie, "GET", "/me");
    expect(me.json<object>()).not.toHaveProperty("demoAllowed");
  });
});
