import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { HouseData, PropertyDetail } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import { guest, publishedGuide } from "./guest-helpers.js";
import { READY_FACTS, seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * The Costa Rica distrito rule (spec 028 US7, FR-008a; T019): required when a Costa Rica address
 * is written, never for other countries, and existing properties without one keep working.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;

const create = (body: object) =>
  wsApi(ctx, team.owner, "POST", team.workspaceId, "/properties", body);

const districtError = (body: string) =>
  (JSON.parse(body) as { fields?: Record<string, string[]> }).fields?.districtCode;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"), {}, { propertyCount: 1 });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "district");
  await db.query(`UPDATE workspace SET plan = 'business' WHERE id = $1`, [team.workspaceId]);
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("the Costa Rica distrito rule (FR-008a)", () => {
  it("refuses a Costa Rica property without a distrito and saves one elsewhere without it", async () => {
    const { districtCode: _omitted, ...withoutDistrict } = READY_FACTS;
    const refused = await create({ ...withoutDistrict, name: "Casa Sin Distrito" });
    expect(refused.statusCode).toBe(422);
    expect(districtError(refused.body)).toEqual(["district_required"]);

    const abroad = await create({
      ...withoutDistrict,
      name: "Casa Bocas",
      country: "PA",
      city: "Bocas del Toro",
      timeZone: "America/Panama",
    });
    expect(abroad.statusCode, abroad.body).toBe(201);
  });

  it("refuses a house-data address in Costa Rica without a distrito", async () => {
    const created = await create({ ...READY_FACTS, name: "Casa Datos Distrito" });
    const propertyId = (created.json() as PropertyDetail).id;
    const path = `/properties/${propertyId}/house`;
    const data = (await wsApi(ctx, team.owner, "GET", team.workspaceId, path)).json() as HouseData;
    const response = await wsApi(ctx, team.owner, "PUT", team.workspaceId, path, {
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
      pin: data.pin,
      healthCenter: data.healthCenter,
    });
    expect(response.statusCode).toBe(422);
    const fields = (response.json() as { fields: Record<string, string[]> }).fields;
    expect(fields["address.districtCode"]).toEqual(["district_required"]);
  });

  it("refuses a PATCH that clears a Costa Rica property's distrito", async () => {
    const created = await create({ ...READY_FACTS, name: "Casa Parche" });
    const propertyId = (created.json() as PropertyDetail).id;
    const response = await wsApi(
      ctx,
      team.owner,
      "PATCH",
      team.workspaceId,
      `/properties/${propertyId}`,
      { districtCode: null },
    );
    expect(response.statusCode).toBe(422);
    expect(districtError(response.body)).toEqual(["district_required"]);
  });

  it("keeps an existing Costa Rica property without a distrito readable and its guide served", async () => {
    const published = await publishedGuide(ctx, team, { name: "Casa Antigua" });
    await db.query(`UPDATE property SET district_code = NULL WHERE id = $1`, [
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
  });
});
