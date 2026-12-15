import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { PropertyBenefits, StayBenefitCode, StayOverview } from "@guidesk/contracts";
import { insertZone, liveCode } from "./benefits-helpers.js";
import { systemQuery } from "./helpers.js";
import { addStay, crDate, publishedGuide, type PublishedGuide } from "./guest-helpers.js";
import { insertStay, seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * The host's Benefits codes (spec 028 US1, US6, US7; T016, T022, T041): codes follow stays written
 * through the endpoints, the stay page shows the code or why there is none, owners and admins
 * extend it, and the property page shows today's stay.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let other: TeamWorkspace;
let zoned: PublishedGuide;
let unzoned: PublishedGuide;

/** A fictional zone on the Caribbean coast, far from every other test file's houses. */
const CARIBE = { latitude: 9.65, longitude: -82.75 };
const IN_CARIBE = {
  country: "CR",
  timeZone: "America/Costa_Rica",
  pin: { latitude: 9.651, longitude: -82.751 },
};

const overview = async (member: TeamWorkspace["owner"], stayId: string, t = team) =>
  wsApi(ctx, member, "GET", t.workspaceId, `/stays/${stayId}`);

const codeOf = async (stayId: string, member = team.owner) =>
  ((await overview(member, stayId)).json() as StayOverview).benefitCode;

const extend = (member: TeamWorkspace["owner"], stayId: string, extendedUntil: string | null) =>
  wsApi(ctx, member, "PUT", team.workspaceId, `/stays/${stayId}/benefit-code`, { extendedUntil });

beforeAll(async () => {
  // Three properties: a fixed count keeps the second-factor threshold out of the way.
  ctx = await createTestApp(inject("databaseUrl"), {}, { propertyCount: 1 });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "staycode");
  await db.query(`UPDATE workspace SET extra_property_plan = 'business' WHERE id = $1`, [
    team.workspaceId,
  ]);
  other = await seedTeam(ctx, db, "staycode-other");
  await insertZone(db, "prueba-caribe", "Prueba Caribe", "PRX", CARIBE, 3);
  zoned = await publishedGuide(ctx, team, { name: "Casa Caribe", place: IN_CARIBE });
  unzoned = await publishedGuide(ctx, team, { name: "Casa Sámara" });
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("codes follow stays written through the endpoints (T016)", () => {
  it("gives a manual stay a code and revokes it when the stay is cancelled", async () => {
    const stayId = await addStay(ctx, team, zoned.propertyId, 1);
    expect(await liveCode(db, stayId)).toMatch(/^PRX-/);
    const cancelled = await wsApi(
      ctx,
      team.owner,
      "POST",
      team.workspaceId,
      `/stays/${stayId}/cancel`,
    );
    expect(cancelled.statusCode, cancelled.body).toBeLessThan(300);
    expect(await liveCode(db, stayId)).toBeUndefined();
    expect(await codeOf(stayId)).toMatchObject({ state: "revoked", canExtend: false });
  });

  it("uses the country code for a property outside every zone", async () => {
    const stayId = await addStay(ctx, team, unzoned.propertyId, 1);
    expect(await liveCode(db, stayId)).toMatch(/^CR-/);
  });
});

describe("the stay page's code (FR-025, FR-027)", () => {
  it("shows the code, its last day and «Extender» to owners and admins only", async () => {
    const stayId = await addStay(ctx, team, zoned.propertyId, 0, 2);
    const code = await liveCode(db, stayId);
    const expected = {
      code,
      state: "active",
      validUntil: crDate(2),
      extendedUntil: null,
      maxExtension: crDate(32),
    };
    expect(await codeOf(stayId, team.owner)).toEqual({ ...expected, canExtend: true });
    expect(await codeOf(stayId, team.admin)).toEqual({ ...expected, canExtend: true });
    expect(await codeOf(stayId, team.agent)).toEqual({ ...expected, canExtend: false });
  });

  it("says why a stay has no code", async () => {
    // A house saved before spec 028 required the pin.
    await db.query(`UPDATE property SET latitude = NULL, longitude = NULL WHERE id = $1`, [
      unzoned.propertyId,
    ]);
    const pinless = await addStay(ctx, team, unzoned.propertyId, 2);
    expect(await codeOf(pinless)).toEqual({ missing: "no_pin" });
    await db.query(
      `UPDATE property SET latitude = 9.88, longitude = -85.53, country = NULL WHERE id = $1`,
      [unzoned.propertyId],
    );
    expect(await codeOf(pinless)).toEqual({ missing: "no_country" });
    // The country completes the place, and the stay gets its code at once (FR-001).
    await db.query(`UPDATE property SET country = 'CR' WHERE id = $1`, [unzoned.propertyId]);
    expect(await codeOf(pinless)).toMatchObject({
      state: "upcoming",
      code: expect.stringMatching(/^CR-/) as unknown as string,
    });

    const block = await insertStay(db, team.workspaceId, zoned.propertyId, {
      checkInDate: crDate(10),
      checkoutDate: crDate(12),
      mayBeBlock: true,
    });
    expect(await codeOf(block)).toEqual({ missing: "not_a_stay" });

    // A stay that ended before this spec has no code.
    const past = await insertStay(db, team.workspaceId, zoned.propertyId, {
      checkInDate: crDate(-9),
      checkoutDate: crDate(-7),
    });
    expect(await codeOf(past)).toEqual({ missing: "past_stay" });
  });
});

describe("extending a code (US6)", () => {
  let stayId: string;

  beforeAll(async () => {
    stayId = await addStay(ctx, team, zoned.propertyId, 4, 2);
  });

  it("lets the owner extend to checkout + 30 and the admin remove it", async () => {
    const extended = await extend(team.owner, stayId, crDate(36));
    expect(extended.statusCode, extended.body).toBe(200);
    expect(extended.json()).toMatchObject({
      validUntil: crDate(36),
      extendedUntil: crDate(36),
      canExtend: true,
    });
    expect(await codeOf(stayId)).toMatchObject({ validUntil: crDate(36) });
    const removed = await extend(team.admin, stayId, null);
    expect(removed.statusCode, removed.body).toBe(200);
    expect(removed.json() as StayBenefitCode).toMatchObject({
      validUntil: crDate(6),
      extendedUntil: null,
    });
  });

  it("refuses checkout + 31, the checkout day and earlier with 422", async () => {
    for (const day of [crDate(37), crDate(6), crDate(5)]) {
      const response = await extend(team.owner, stayId, day);
      expect(response.statusCode).toBe(422);
      expect((response.json() as { fields: Record<string, string[]> }).fields).toEqual({
        extendedUntil: ["extension_out_of_range"],
      });
    }
  });

  it("forbids agents and hides the stay from other workspaces", async () => {
    expect((await extend(team.agent, stayId, crDate(10))).statusCode).toBe(403);
    const elsewhere = await wsApi(
      ctx,
      other.owner,
      "PUT",
      other.workspaceId,
      `/stays/${stayId}/benefit-code`,
      { extendedUntil: crDate(10) },
    );
    expect(elsewhere.statusCode).toBe(404);
    expect((await overview(other.owner, stayId, other)).statusCode).toBe(404);
  });

  it("is not found for a stay without a live code", async () => {
    const block = await insertStay(db, team.workspaceId, zoned.propertyId, {
      checkInDate: crDate(3),
      checkoutDate: crDate(5),
      mayBeBlock: true,
    });
    expect((await extend(team.owner, block, crDate(8))).statusCode).toBe(404);
  });

  it("keeps the code itself out of reach of the app role (RLS and the guard)", async () => {
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM benefit_code WHERE stay_id = $1`,
      [stayId],
    );
    await expect(
      db.query(
        `BEGIN; SET LOCAL ROLE guidesk_app;
         SELECT set_config('app.user_id', '${team.owner.userId}', true),
                set_config('app.workspace_id', '${team.workspaceId}', true);
         UPDATE benefit_code SET code = 'PR-2222-2222' WHERE id = '${rows[0]!.id}'; COMMIT;`,
      ),
    ).rejects.toThrow();
    await db.query("ROLLBACK");
  });
});

describe("the property page's Benefits card (FR-026, FR-027; T022)", () => {
  const card = async (propertyId: string, member = team.agent, t = team) =>
    wsApi(ctx, member, "GET", t.workspaceId, `/properties/${propertyId}/benefits`);

  it("names the zone and today's stay with its code", async () => {
    const zonedProperty = await publishedGuide(ctx, team, { name: "Casa Hoy", place: IN_CARIBE });
    const stayId = await addStay(ctx, team, zonedProperty.propertyId, 0, 2);
    const response = await card(zonedProperty.propertyId);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({
      zone: { name: "Prueba Caribe" },
      needsPin: false,
      needsCountry: false,
      today: {
        stayId,
        checkInDate: crDate(0),
        checkoutDate: crDate(2),
        channel: "Directo",
        guests: null,
        code: (await liveCode(db, stayId)) ?? null,
      },
    } satisfies PropertyBenefits);
  });

  it("asks for the pin, or for the country outside every zone", async () => {
    expect((await card(unzoned.propertyId)).json()).toEqual({
      zone: null,
      needsPin: false,
      needsCountry: false,
      today: null,
    });
    await db.query(`UPDATE property SET latitude = NULL, longitude = NULL WHERE id = $1`, [
      unzoned.propertyId,
    ]);
    expect((await card(unzoned.propertyId)).json()).toMatchObject({ needsPin: true });
    await db.query(
      `UPDATE property SET latitude = 9.88, longitude = -85.53, country = NULL WHERE id = $1`,
      [unzoned.propertyId],
    );
    expect((await card(unzoned.propertyId)).json()).toMatchObject({
      needsPin: false,
      needsCountry: true,
    });
    await db.query(`UPDATE property SET country = 'CR' WHERE id = $1`, [unzoned.propertyId]);
  });

  it("is not found for another workspace", async () => {
    const response = await card(zoned.propertyId, other.owner, other);
    expect(response.statusCode).toBe(404);
  });
});
