import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { GuestGuide } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import {
  addItem,
  addStay,
  copyStayLink,
  enableRequestChannels,
  exchange,
  guest,
  guideApi,
  HOST_EMAIL,
  HOST_WHATSAPP,
  houseSession,
  LOCKBOX,
  publish,
  publishedGuide,
  WIFI_PASSWORD,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * The guide home's data (spec 026 US1, T025): the check-in card, Wi-Fi, «Cómo llegar» and block
 * tiles, and the AC-SEC-001 sweep: no guest response carries a code value. All values are
 * fictional.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house: PublishedGuide;
let plain: PublishedGuide;
let gateId: string;
const GATE = "731846";

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "guestguidev2");
  house = await publishedGuide(ctx, team);
  plain = await publishedGuide(ctx, team, { name: "Casa Sin Pin" });
  // A house saved before spec 028 required the pin.
  await db.query(`UPDATE property SET latitude = NULL, longitude = NULL WHERE id = $1`, [
    plain.propertyId,
  ]);
  const gate = await guideApi(
    ctx,
    team.owner,
    team,
    house.propertyId,
    "POST",
    "/guide/locked-fields",
    {
      kind: "gate_code",
      label: "Portón",
      value: GATE,
    },
  );
  gateId = (gate.json() as { id: string }).id;
  await db.query(
    `UPDATE property SET access_method = 'gate_keybox', check_in_note = 'La caja está junto al portón.',
       wifi_network = 'CasaColibri', gate_code_field_id = $1, lockbox_code_field_id = $2,
       wifi_password_field_id = $3, district_code = '10105', city = 'San José', region = 'San José',
       postal_code = '10105', latitude = 9.9213, longitude = -84.0617
     WHERE id = $4`,
    [gateId, house.lockboxId, house.wifiId, house.propertyId],
  );
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const read = async (publicId: string, lang: "es" | "en" = "es") => {
  const response = await guest(ctx, "GET", `/api/v1/guest/guides/${publicId}?lang=${lang}`, {
    cookie: await houseSession(ctx, team, db, publicId),
  });
  expect(response.statusCode, response.body).toBe(200);
  return { body: response.body, guide: response.json() as GuestGuide };
};

describe("guest guide v2 (spec 026 US1)", () => {
  it("builds the card rows from the access method, with a field only for set codes (FR-002)", async () => {
    const { guide } = await read(house.publicId);
    expect(guide.checkIn).toEqual({
      rows: [
        { method: "gate", fieldId: gateId },
        { method: "keybox", fieldId: house.lockboxId },
      ],
      note: "La caja está junto al portón.",
      stepsSectionId: null,
    });
    expect(guide.wifi).toEqual({ network: "CasaColibri", fieldId: house.wifiId, password: null });
    const other = await read(plain.publicId);
    expect(other.guide.checkIn.rows).toEqual([]);
    expect(other.guide.wifi.network).toBeNull();
  });

  it("prints the Costa Rica address and opens the map at the pin (FR-004, FR-005)", async () => {
    const { guide } = await read(house.publicId);
    expect(guide.address).toEqual({
      printed: "Calle Ficticia 123\nZapote, San José, San José, 10105",
      copyLine: "Calle Ficticia 123; Zapote, San José, San José, 10105",
    });
    expect(guide.facts.address).toBe(guide.address?.copyLine);
    expect(guide.map?.plusCode).toMatch(/^[23456789CFGHJMPQRVWX]{8}\+[23456789CFGHJMPQRVWX]{2}$/);
    expect(guide.map?.googleUrl).toBe(
      "https://www.google.com/maps/search/?api=1&query=9.9213%2C-84.0617",
    );
    expect(guide.map?.wazeUrl).toBe("https://waze.com/ul?ll=9.9213%2C-84.0617&navigate=yes");
    const uber = new URL(guide.map!.uberUrl!);
    expect(uber.host).toBe("m.uber.com");
    expect(JSON.parse(uber.searchParams.get("drop[0]")!)).toEqual({
      latitude: 9.9213,
      longitude: -84.0617,
      addressLine1: "Casa Colibrí",
    });
  });

  it("names the zone: distrito and cantón in Costa Rica, else city and region (FR-001)", async () => {
    expect((await read(house.publicId)).guide.zone).toBe("Zapote, San José");
    // No distrito: the city (and region, when set).
    expect((await read(plain.publicId)).guide.zone).toBe("Sámara");
    await db.query(`UPDATE property SET region = 'Guanacaste' WHERE id = $1`, [plain.propertyId]);
    expect((await read(plain.publicId)).guide.zone).toBe("Sámara, Guanacaste");
    await db.query(`UPDATE property SET city = NULL, region = NULL WHERE id = $1`, [
      plain.propertyId,
    ]);
    expect((await read(plain.publicId)).guide.zone).toBeNull();
    await db.query(`UPDATE property SET city = 'Sámara', region = NULL WHERE id = $1`, [
      plain.propertyId,
    ]);
  });

  it("searches the printed address without a pin, with no Uber link and no frame", async () => {
    const { guide } = await read(plain.publicId);
    expect(guide.address).toEqual({
      printed: "Calle Ficticia 123, Sámara",
      copyLine: "Calle Ficticia 123, Sámara",
    });
    expect(guide.map).toEqual({
      plusCode: null,
      googleUrl:
        "https://www.google.com/maps/search/?api=1&query=Calle%20Ficticia%20123%2C%20S%C3%A1mara",
      wazeUrl: "https://waze.com/ul?q=Calle%20Ficticia%20123%2C%20S%C3%A1mara&navigate=yes",
      uberUrl: null,
    });
  });

  it("shows the host's enabled channels, and the urgent phone falls back to WhatsApp (FR-024)", async () => {
    expect((await read(plain.publicId)).guide.contact).toEqual({
      whatsapp: null,
      email: null,
      urgentPhone: null,
    });
    await enableRequestChannels(ctx, team);
    expect((await read(plain.publicId)).guide.contact).toEqual({
      whatsapp: HOST_WHATSAPP,
      email: HOST_EMAIL,
      urgentPhone: HOST_WHATSAPP,
    });
    await db.query(
      `UPDATE workspace_contact SET email_enabled = false, urgent_phone = '50622223333' WHERE workspace_id = $1`,
      [team.workspaceId],
    );
    expect((await read(plain.publicId)).guide.contact).toEqual({
      whatsapp: HOST_WHATSAPP,
      email: null,
      urgentPhone: "50622223333",
    });
  });

  it("adds the health center, its directions, and a straight-line distance only with both pins (spec 026 T078, FR-015)", async () => {
    expect((await read(house.publicId)).guide.healthCenter).toBeNull();
    const setCenter = async (propertyId: string, pin: [number, number] | null) =>
      db.query(
        `UPDATE property SET health_center_name = 'Clínica Ficticia', health_center_phone = '50622220000',
           health_center_hours = 'Abierta 24 horas', health_center_latitude = $1,
           health_center_longitude = $2
         WHERE id = $3`,
        [pin?.[0] ?? null, pin?.[1] ?? null, propertyId],
      );
    // 0.0287° of latitude north of the house: about 3.19 km, printed with one decimal.
    await setCenter(house.propertyId, [9.95, -84.0617]);
    expect((await read(house.publicId)).guide.healthCenter).toEqual({
      name: "Clínica Ficticia",
      hours: "Abierta 24 horas",
      phone: "50622220000",
      distanceKm: 3.2,
      directionsUrl: "https://www.google.com/maps/search/?api=1&query=9.95%2C-84.0617",
    });
    // The house without a pin: directions, but no distance.
    await setCenter(plain.propertyId, [9.95, -84.0617]);
    expect((await read(plain.publicId)).guide.healthCenter).toMatchObject({
      distanceKm: null,
      directionsUrl: "https://www.google.com/maps/search/?api=1&query=9.95%2C-84.0617",
    });
    // A center without a pin: neither.
    await setCenter(plain.propertyId, null);
    expect((await read(plain.publicId)).guide.healthCenter).toMatchObject({
      name: "Clínica Ficticia",
      distanceKm: null,
      directionsUrl: null,
    });
  });

  it("lists block tiles with the block's first photo, and never the emergency block (FR-007)", async () => {
    const { rows } = await db.query<{ id: string }>(
      `WITH prefix AS (SELECT 'media/' || $1::text || '/' || gen_random_uuid() || '/' AS p)
       INSERT INTO media_object (workspace_id, kind, status, object_prefix, bytes, width, height, variants)
       SELECT $1::uuid, 'image', 'ready', p, 100, 1200, 800,
         jsonb_build_object('large', jsonb_build_object('key', p || 'large.webp'),
                            'small', jsonb_build_object('key', p || 'small.webp'))
       FROM prefix
       RETURNING id`,
      [team.workspaceId],
    );
    const mediaId = rows[0]!.id;
    await addItem(ctx, team, plain.propertyId, "house_rules", {
      kind: "image",
      language: "es",
      mediaId,
    });
    await addItem(ctx, team, plain.propertyId, "emergency", {
      kind: "text",
      language: "es",
      doc: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "Llame al 911." }] }],
      },
    });
    await publish(ctx, team, plain.propertyId);
    const { guide } = await read(plain.publicId);
    expect(guide.blocks.map((block) => block.kind)).not.toContain("emergency");
    expect(guide.sections.map((section) => section.kind)).toContain("emergency");
    const rules = guide.blocks.find((block) => block.kind === "house_rules");
    expect(rules?.photo).toEqual({
      url: `/api/v1/guest/media/${plain.publicId}/${mediaId}/large`,
      smallUrl: `/api/v1/guest/media/${plain.publicId}/${mediaId}/small`,
      // Spec 036b FR-013: the large variant's size, for `srcset`.
      width: 1200,
      height: 800,
      alt: "",
    });
    expect(guide.blocks.find((block) => block.kind === "wifi")?.photo).toBeNull();
  });

  it("never sends a code value in a guest response (AC-SEC-001)", async () => {
    const stayId = await addStay(ctx, team, house.propertyId, 0);
    const { token } = await copyStayLink(ctx, team, house.propertyId, stayId);
    const cookie = (await exchange(ctx, token)).cookie!;
    const bodies = [
      (await read(house.publicId, "es")).body,
      (await read(house.publicId, "en")).body,
      (await guest(ctx, "GET", `/api/v1/guest/guides/${house.publicId}/extras`, { cookie })).body,
      (await guest(ctx, "GET", `/api/v1/guest/session?publicId=${house.publicId}`, { cookie }))
        .body,
      (
        await guest(ctx, "GET", `/api/v1/guest/extras/requests?publicId=${house.publicId}`, {
          cookie,
        })
      ).body,
    ];
    for (const body of bodies) {
      for (const code of [GATE, LOCKBOX, WIFI_PASSWORD]) expect(body).not.toContain(code);
    }
  });
});
