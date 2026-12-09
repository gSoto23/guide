import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { HouseData, HouseDataSaved, PropertyDetail } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import { READY_FACTS, seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * «Editar datos de la casa» (spec 026 US2, T037, FR-016 to FR-020): the house data read and save,
 * codes as locked fields behind step-up, the note warning without echo, the distrito lists and the
 * optimistic version. All codes, addresses and phones are fictional.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let propertyId: string;

const GATE = "418273";
const LOCKBOX = "5521";
const WIFI = "PalmeraAzul77";

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "house");
  const created = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/properties", {
    ...READY_FACTS,
    name: "Casa Datos",
  });
  propertyId = (created.json() as PropertyDetail).id;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const house = (member = team.owner) =>
  wsApi(ctx, member, "GET", team.workspaceId, `/properties/${propertyId}/house`);
const save = (body: object, member = team.owner) =>
  wsApi(ctx, member, "PUT", team.workspaceId, `/properties/${propertyId}/house`, body);

async function current(): Promise<HouseData> {
  return (await house()).json() as HouseData;
}

/** A full body from the current state, as the form sends it. */
async function bodyFrom(changes: object = {}) {
  const data = await current();
  return {
    version: data.version,
    checkInTime: data.checkInTime,
    checkoutTime: data.checkoutTime,
    wifi: { network: data.wifi.network },
    accessMethod: data.accessMethod,
    checkInNote: data.checkInNote,
    address: {
      country: data.address.country,
      districtCode: data.address.districtCode,
      line1: data.address.line1,
      unit: data.address.unit,
      city: data.address.city,
      region: data.address.region,
      postalCode: data.address.postalCode,
    },
    pin: data.pin,
    healthCenter: data.healthCenter,
    ...changes,
  };
}

describe("house data", () => {
  it("reads the defaults for a new property", async () => {
    const data = await current();
    expect(data).toMatchObject({
      checkInTime: "15:00",
      checkoutTime: "11:00",
      timeZone: "America/Costa_Rica",
      wifi: { network: null, password: null },
      accessMethod: null,
      codes: { gate: null, lockbox: null },
      missingCodes: [],
      checkInNote: null,
      address: {
        country: "CR",
        districtCode: "50205",
        line1: "Calle Ficticia 123",
        city: "Nicoya",
      },
      pin: null,
      healthCenter: null,
    });
    expect(data.version).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("saves the access method, codes, Wi-Fi, address and pin without returning a code (FR-016, FR-017)", async () => {
    const response = await save(
      await bodyFrom({
        accessMethod: "gate_keybox",
        gateCode: GATE,
        lockboxCode: LOCKBOX,
        wifi: { network: "CasaDatos", password: { value: WIFI, public: false } },
        checkInNote: "La caja está a la izquierda del portón.",
        address: {
          country: "CR",
          districtCode: "10105",
          line1: "200 m norte de la iglesia",
          unit: null,
          city: null,
          region: null,
          postalCode: null,
        },
        pin: { latitude: 9.92, longitude: -84.05 },
        healthCenter: {
          name: "EBAIS Zapote",
          phone: "2222-3333",
          hours: "L–V 7:00–16:00",
          pin: null,
        },
      }),
    );
    expect(response.statusCode, response.body).toBe(200);
    const text = response.body;
    for (const secret of [GATE, LOCKBOX, WIFI]) expect(text).not.toContain(secret);
    const saved = response.json() as HouseDataSaved;
    expect(saved).toMatchObject({
      accessMethod: "gate_keybox",
      codes: { gate: { set: true }, lockbox: { set: true } },
      missingCodes: [],
      wifi: { network: "CasaDatos", password: { set: true, public: false } },
      address: {
        districtCode: "10105",
        city: "San José",
        region: "San José",
        postalCode: "10105",
        printed: "200 m norte de la iglesia\nZapote, San José, San José, 10105",
      },
      pin: { latitude: 9.92, longitude: -84.05 },
      healthCenter: { name: "EBAIS Zapote", phone: "50622223333" },
      warnings: { noteHasCode: false },
    });
    // Codes are host locked fields in the arrival section, and the property points to them.
    const { rows } = await db.query<{
      kind: string;
      source: string;
      section_kind: string;
      encrypted: boolean;
    }>(
      `SELECT r.kind, r.source, r.section_kind, r.value_ciphertext IS NOT NULL AS encrypted
         FROM restricted_value r JOIN property p ON p.id = r.property_id
        WHERE p.id = $1 AND r.id IN (p.gate_code_field_id, p.lockbox_code_field_id, p.wifi_password_field_id)
        ORDER BY r.kind`,
      [propertyId],
    );
    expect(rows).toEqual([
      { kind: "gate_code", source: "host", section_kind: "arrival", encrypted: true },
      { kind: "lockbox_code", source: "host", section_kind: "arrival", encrypted: true },
      { kind: "wifi_password", source: "host", section_kind: "arrival", encrypted: true },
    ]);
  });

  it("warns on the save that changes a code the note holds, and not for a code it replaces", async () => {
    const changed = await save(
      await bodyFrom({ gateCode: "552019", checkInNote: "El portón abre con 552019." }),
    );
    expect(changed.statusCode, changed.body).toBe(200);
    expect((changed.json() as HouseDataSaved).warnings).toEqual({ noteHasCode: true });
    const stale = await save(
      await bodyFrom({ gateCode: GATE, checkInNote: "El portón abre con 552019." }),
    );
    expect((stale.json() as HouseDataSaved).warnings).toEqual({ noteHasCode: false });
  });

  it("warns when the note holds a saved code, without echoing it (FR-019)", async () => {
    const response = await save(
      await bodyFrom({ checkInNote: `El portón abre con 41-82-73 y la caja a la izquierda.` }),
    );
    expect(response.statusCode).toBe(200);
    const saved = response.json() as HouseDataSaved;
    expect(saved.warnings).toEqual({ noteHasCode: true });
    expect(response.body).not.toContain(GATE);
  });

  it("deletes a code with null and reports it missing for the method", async () => {
    const response = await save(await bodyFrom({ lockboxCode: null }));
    expect(response.statusCode).toBe(200);
    const saved = response.json() as HouseDataSaved;
    expect(saved.codes.lockbox).toBeNull();
    expect(saved.missingCodes).toEqual(["lockbox"]);
    const { rows } = await db.query<{ lockbox: string | null; count: number }>(
      `SELECT lockbox_code_field_id AS lockbox,
              (SELECT count(*)::int FROM restricted_value WHERE property_id = $1 AND kind = 'lockbox_code') AS count
         FROM property WHERE id = $1`,
      [propertyId],
    );
    expect(rows[0]).toEqual({ lockbox: null, count: 0 });
  });

  it("makes the Wi-Fi password public and back", async () => {
    const shown = await save(
      await bodyFrom({ wifi: { network: "CasaDatos", password: { public: true } } }),
    );
    expect((shown.json() as HouseDataSaved).wifi.password).toMatchObject({
      set: true,
      public: true,
    });
    const hidden = await save(
      await bodyFrom({ wifi: { network: "CasaDatos", password: { public: false } } }),
    );
    expect((hidden.json() as HouseDataSaved).wifi.password).toMatchObject({
      set: true,
      public: false,
    });
  });

  it("asks for a recent sign-in only when the save writes a code (contracts/api.md)", async () => {
    await db.query(
      `UPDATE session_assurance SET strong_auth_at = now() - interval '1 hour' WHERE user_id = $1`,
      [team.admin.userId],
    );
    const withCode = await save(await bodyFrom({ lockboxCode: "7788" }), team.admin);
    expect(withCode.statusCode).toBe(403);
    expect(withCode.json()).toMatchObject({ code: "step_up_required" });
    const withoutCode = await save(await bodyFrom({ checkInNote: "Sin códigos." }), team.admin);
    expect(withoutCode.statusCode).toBe(200);
    await db.query(`UPDATE session_assurance SET strong_auth_at = now() WHERE user_id = $1`, [
      team.admin.userId,
    ]);
  });

  it("lets an agent read but not save (FR-016)", async () => {
    const read = await house(team.agent);
    expect(read.statusCode).toBe(200);
    expect(read.body).not.toContain(GATE);
    const write = await save(await bodyFrom({ checkInNote: "Intento." }), team.agent);
    expect(write.statusCode).toBe(403);
  });

  it("rejects a stale version, an unknown distrito and field errors", async () => {
    const stale = await save({ ...(await bodyFrom()), version: "2020-01-01T00:00:00.000Z" });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ code: "version_conflict" });

    // Audit S2: two saves sent at once with the same version: one wins, the other conflicts.
    const same = await bodyFrom();
    const both = await Promise.all([
      save({ ...same, checkInNote: "Primera." }),
      save({ ...same, checkInNote: "Segunda." }),
    ]);
    expect(both.map((response) => response.statusCode).sort()).toEqual([200, 409]);

    const body = await bodyFrom();
    const unknown = await save({ ...body, address: { ...body.address, districtCode: "79999" } });
    expect(unknown.statusCode).toBe(422);
    expect(unknown.json()).toMatchObject({ code: "unknown_district" });

    const invalid = await save({
      ...body,
      checkInNote: "x".repeat(201),
      pin: { latitude: 100, longitude: -74 },
    });
    expect(invalid.statusCode).toBe(422);
    expect(invalid.json()).toMatchObject({ code: "validation_failed" });

    const phone = await save({
      ...body,
      healthCenter: { name: "EBAIS", phone: "12", hours: null, pin: null },
    });
    expect(phone.statusCode).toBe(422);
    expect(phone.json()).toMatchObject({ fields: { "healthCenter.phone": ["invalid_phone"] } });
  });

  it("creates a property «A mano» with a distrito and a pin, and edits the distrito (FR-020, FR-022)", async () => {
    const created = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/properties", {
      ...READY_FACTS,
      name: "Casa Distrito",
      city: "Escrito a mano",
      districtCode: "50205",
      pin: { latitude: 9.87, longitude: -85.55 },
    });
    expect(created.statusCode).toBe(201);
    const detail = created.json() as PropertyDetail;
    expect(detail).toMatchObject({
      city: "Nicoya",
      region: "Guanacaste",
      postalCode: "50205",
      districtCode: "50205",
      pin: { latitude: 9.87, longitude: -85.55 },
    });
    const patched = await wsApi(
      ctx,
      team.owner,
      "PATCH",
      team.workspaceId,
      `/properties/${detail.id}`,
      { districtCode: "10105", postalCode: "10199" },
    );
    expect(patched.json()).toMatchObject({
      city: "San José",
      region: "San José",
      postalCode: "10199",
      districtCode: "10105",
    });
    const unknown = await wsApi(ctx, team.owner, "POST", team.workspaceId, "/properties", {
      ...READY_FACTS,
      name: "Casa Inventada",
      districtCode: "79999",
    });
    expect(unknown.statusCode).toBe(422);
    expect(unknown.json()).toMatchObject({ code: "unknown_district" });
  });

  it("returns 404 for a property of another workspace", async () => {
    const other = await seedTeam(ctx, db, "house-other");
    const response = await wsApi(
      ctx,
      other.owner,
      "GET",
      other.workspaceId,
      `/properties/${propertyId}/house`,
    );
    expect(response.statusCode).toBe(404);
  });
});
