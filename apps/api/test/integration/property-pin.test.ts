import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { HouseData, PropertyDetail } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import { guest, publishedGuide } from "./guest-helpers.js";
import { READY_FACTS, seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Every house has a pin, and the pin gives the zone (spec 028 US7, FR-008, FR-008a; T019): the pin
 * is required when a house is created and when its house data is saved, in every country; the
 * distrito stays optional; houses saved before this spec without a pin keep working.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let laFortuna = "";

/** 3 km from La Fortuna's central park, inside its 10 km circle. */
const IN_LA_FORTUNA = { latitude: 10.4755, longitude: -84.6185 };

const create = (body: object) =>
  wsApi(ctx, team.owner, "POST", team.workspaceId, "/properties", body);

const fieldsOf = (body: string) =>
  (JSON.parse(body) as { fields?: Record<string, string[]> }).fields ?? {};

const zoneOf = async (propertyId: string) =>
  (
    await db.query<{ zone_id: string | null }>(`SELECT zone_id FROM property WHERE id = $1`, [
      propertyId,
    ])
  ).rows[0]!.zone_id;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"), {}, { propertyCount: 1 });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "propertypin");
  await db.query(`UPDATE workspace SET extra_property_plan = 'business' WHERE id = $1`, [
    team.workspaceId,
  ]);
  const { rows } = await db.query<{ id: string }>(`SELECT id FROM zone WHERE slug = 'la-fortuna'`);
  laFortuna = rows[0]!.id;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("the pin (FR-008a)", () => {
  it("refuses a new house without a pin, in Costa Rica and elsewhere", async () => {
    const { pin: _omitted, ...withoutPin } = READY_FACTS;
    for (const place of [
      {},
      { country: "PA", city: "Bocas del Toro", timeZone: "America/Panama" },
    ]) {
      const refused = await create({ ...withoutPin, ...place, name: "Casa Sin Pin" });
      expect(refused.statusCode).toBe(422);
      expect(Object.keys(fieldsOf(refused.body))).toContain("pin");
    }
  });

  it("creates a Costa Rica house without a distrito, and stores the zone of its pin", async () => {
    const created = await create({ ...READY_FACTS, name: "Casa Arenal", pin: IN_LA_FORTUNA });
    expect(created.statusCode, created.body).toBe(201);
    const house = created.json() as PropertyDetail;
    expect(house.districtCode).toBeNull();
    expect(await zoneOf(house.id)).toBe(laFortuna);

    // A distrito with an explicit `country: null` is not a Costa Rica house any more.
    const cleared = await wsApi(
      ctx,
      team.owner,
      "PATCH",
      team.workspaceId,
      `/properties/${house.id}`,
      {
        country: null,
        districtCode: "60101",
      },
    );
    expect(cleared.statusCode).toBe(422);
    expect(fieldsOf(cleared.body).districtCode).toEqual(["country_not_cr"]);
  });

  it("refuses a house-data save without the pin, and moves the zone with the pin", async () => {
    const created = await create({ ...READY_FACTS, name: "Casa Mudanza", pin: IN_LA_FORTUNA });
    const propertyId = (created.json() as PropertyDetail).id;
    const path = `/properties/${propertyId}/house`;
    const data = (await wsApi(ctx, team.owner, "GET", team.workspaceId, path)).json() as HouseData;
    expect(data.pin).toEqual(IN_LA_FORTUNA);
    const body = (pin: unknown) => ({
      version: data.version,
      checkInTime: data.checkInTime,
      checkoutTime: data.checkoutTime,
      wifi: { network: data.wifi.network },
      accessMethod: data.accessMethod,
      checkInNote: data.checkInNote,
      address: {
        country: data.address.country,
        districtCode: null,
        line1: data.address.line1,
        unit: data.address.unit,
        city: data.address.city,
        region: data.address.region,
        postalCode: data.address.postalCode,
      },
      pin,
      healthCenter: data.healthCenter,
    });
    const refused = await wsApi(ctx, team.owner, "PUT", team.workspaceId, path, body(null));
    expect(refused.statusCode).toBe(422);
    expect(Object.keys(fieldsOf(refused.body))).toContain("pin");

    const moved = await wsApi(
      ctx,
      team.owner,
      "PUT",
      team.workspaceId,
      path,
      body(READY_FACTS.pin),
    );
    expect(moved.statusCode, moved.body).toBe(200);
    expect(await zoneOf(propertyId)).toBeNull();
  });

  it("keeps a house saved before this spec without a pin readable, editable and served", async () => {
    const published = await publishedGuide(ctx, team, { name: "Casa Antigua" });
    await db.query(`UPDATE property SET latitude = NULL, longitude = NULL WHERE id = $1`, [
      published.propertyId,
    ]);
    const read = await wsApi(
      ctx,
      team.owner,
      "GET",
      team.workspaceId,
      `/properties/${published.propertyId}`,
    );
    expect(read.statusCode).toBe(200);
    const renamed = await wsApi(
      ctx,
      team.owner,
      "PATCH",
      team.workspaceId,
      `/properties/${published.propertyId}`,
      { name: "Casa Antigua Renombrada" },
    );
    expect(renamed.statusCode, renamed.body).toBe(200);
    const guide = await guest(ctx, "GET", `/api/v1/guest/guides/${published.publicId}`);
    expect(guide.statusCode).toBe(200);
    expect((guide.json() as { benefits: unknown }).benefits).toBeNull();
  });
});
