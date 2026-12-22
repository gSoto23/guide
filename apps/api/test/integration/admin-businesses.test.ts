import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { AdminZone, BusinessDetail, BusinessInput, BusinessList } from "@guidesk/contracts";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { insertBusiness } from "./benefits-helpers.js";
import { systemQuery } from "./helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * «Comercios y ofertas» API (spec 027 T023, FR-013 to FR-021): create, read, update with the
 * revision, list with the chip counts, status changes with their rules and the 10-minute passkey
 * confirmation for «Sacar de la red», the 026 address, pin and phone rules, and one admin record
 * per write. Fictional businesses.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff = "";
let staffUserId = "";
let zoneId = "";
let otherZoneId = "";

const CLOSED = { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] };

function input(overrides: Partial<BusinessInput> = {}): BusinessInput {
  return {
    name: "Soda La Ceiba",
    category: "food",
    contractSignedOn: "2026-11-30",
    address: { districtCode: "21007", line1: "200 m norte de la iglesia", postalCode: null },
    pin: { latitude: 10.4713, longitude: -84.6453 },
    hours: {
      ...CLOSED,
      mon: [
        { open: "08:00", close: "14:00" },
        { open: "17:00", close: "22:00" },
      ],
    },
    links: {
      instagram: "https://instagram.com/sodalaceiba",
      tiktok: null,
      website: "https://example.com/soda",
    },
    booking: { enabled: true, whatsapp: "8888 7777", asksTime: true, asksParty: false },
    ...overrides,
  };
}

async function create(overrides: Partial<BusinessInput> = {}): Promise<BusinessDetail> {
  const response = await adminCall(ctx, staff, "POST", "/businesses", input(overrides));
  expect(response.statusCode, response.body).toBe(201);
  return response.json<BusinessDetail>();
}

async function records(businessId: string) {
  const { rows } = await db.query<{
    action: string;
    staff_user_id: string;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
  }>(
    `SELECT action, staff_user_id, before, after FROM admin_action
      WHERE business_id = $1 ORDER BY created_at, id`,
    [businessId],
  );
  return rows;
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  const account = await staffAccount(ctx, db, { passkey: true });
  staff = account.cookie;
  staffUserId = account.userId;
  const { rows } = await db.query<{ id: string }>(`SELECT id FROM zone WHERE slug = 'la-fortuna'`);
  zoneId = rows[0]!.id;
  // A fictional zone 5 km around Tilarán, 35 km from La Fortuna's center.
  const other = await db.query<{ id: string }>(
    `INSERT INTO zone (slug, name, code_prefix, center_latitude, center_longitude, radius_km)
     VALUES ('prueba-arenal', 'Prueba Arenal', 'PAX', 10.47, -84.97, 5) RETURNING id`,
  );
  otherZoneId = other.rows[0]!.id;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("admin businesses (T023)", () => {
  it("creates a business with every field, normalized, and records it", async () => {
    const created = await create();
    expect(created).toMatchObject({
      name: "Soda La Ceiba",
      zone: { id: zoneId, name: "La Fortuna" },
      address: { districtCode: "21007", line1: "200 m norte de la iglesia", postalCode: "21007" },
      addressText: expect.stringContaining("La Fortuna"),
      pin: { latitude: 10.4713, longitude: -84.6453 },
      links: {
        instagram: "https://instagram.com/sodalaceiba",
        website: "https://example.com/soda",
      },
      booking: { enabled: true, whatsapp: "50688887777", asksTime: true, asksParty: false },
      status: "active",
      statusReason: null,
      revision: 0,
      missing: ["offer", "photo"],
      photos: [],
      offers: [],
      accesses: [],
    });
    expect(created.history).toEqual([
      expect.objectContaining({
        action: "business.created",
        staffName: expect.stringMatching(/\S/),
      }),
    ]);
    const [record] = await records(created.id);
    expect(record).toMatchObject({
      action: "business.created",
      staff_user_id: staffUserId,
      before: null,
      after: expect.objectContaining({ name: "Soda La Ceiba", bookingWhatsapp: "50688887777" }),
    });

    const read = await adminCall(ctx, staff, "GET", `/businesses/${created.id}`);
    expect(read.json<BusinessDetail>()).toEqual(created);
  });

  it("updates with the current revision and refuses a stale one", async () => {
    const created = await create({ name: "Tours Arenal" });
    const update = await adminCall(ctx, staff, "PUT", `/businesses/${created.id}`, {
      ...input({ name: "Tours Arenal Verde", pin: null, address: null }),
      revision: 0,
    });
    expect(update.statusCode, update.body).toBe(200);
    expect(update.json<BusinessDetail>()).toMatchObject({
      name: "Tours Arenal Verde",
      revision: 1,
      address: null,
      pin: null,
      missing: ["pin", "offer", "photo"],
    });
    const stale = await adminCall(ctx, staff, "PUT", `/businesses/${created.id}`, {
      ...input({ name: "Otro nombre" }),
      revision: 0,
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ code: "version_conflict" });
    const updated = (await records(created.id)).find((row) => row.action === "business.updated");
    expect(updated?.before).toMatchObject({ name: "Tours Arenal", districtCode: "21007" });
    expect(updated?.after).toMatchObject({ name: "Tours Arenal Verde", districtCode: null });
  });

  it("keeps a shop with active souvenirs in «souvenirs» (founder decision, 2026-12-10)", async () => {
    const shop = await create({ name: "Tienda Arenal", category: "souvenirs" });
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO souvenir (shop_id, name, points, cost_crc, active)
       VALUES ($1, 'Taza Arenal', 40, 2000, true) RETURNING id`,
      [shop.id],
    );
    const toFood = await adminCall(ctx, staff, "PUT", `/businesses/${shop.id}`, {
      ...input({ name: "Tienda Arenal", category: "food" }),
      revision: 0,
    });
    expect(toFood.statusCode, toFood.body).toBe(422);
    expect(toFood.json()).toMatchObject({
      code: "validation_failed",
      fields: { category: ["has_active_souvenirs"] },
    });
    // Other edits to the shop still save.
    const renamed = await adminCall(ctx, staff, "PUT", `/businesses/${shop.id}`, {
      ...input({ name: "Tienda Arenal Centro", category: "souvenirs" }),
      revision: 0,
    });
    expect(renamed.statusCode, renamed.body).toBe(200);
    // With its souvenirs paused, it can change category.
    await db.query(`UPDATE souvenir SET active = false WHERE id = $1`, [rows[0]!.id]);
    const paused = await adminCall(ctx, staff, "PUT", `/businesses/${shop.id}`, {
      ...input({ name: "Tienda Arenal Centro", category: "food" }),
      revision: 1,
    });
    expect(paused.statusCode, paused.body).toBe(200);
    expect(paused.json<BusinessDetail>().category).toBe("food");
  });

  it("keeps profile edits under the 12-hour sign-in, unlike offers (A-03 waiver)", async () => {
    const created = await create({ name: "Soda El Puente" });
    const later = await staffAccount(ctx, db, { passkey: true, age: "11 minutes" });
    const edit = await adminCall(ctx, later.cookie, "PUT", `/businesses/${created.id}`, {
      ...input({ name: "Soda El Puente Viejo" }),
      revision: 0,
    });
    expect(edit.statusCode, edit.body).toBe(200);
    expect(edit.json<BusinessDetail>()).toMatchObject({ name: "Soda El Puente Viejo" });
    const warned = await adminCall(ctx, later.cookie, "POST", `/businesses/${created.id}/status`, {
      to: "warned",
      reason: "Horario sin actualizar",
      revision: 1,
    });
    expect(warned.statusCode, warned.body).toBe(200);
    const offer = await adminCall(ctx, later.cookie, "POST", `/businesses/${created.id}/offers`, {
      guestDiscountBp: 1000,
      guideskCommissionBp: 300,
      hostCommissionBp: 200,
      conditionEs: "En consumo de comida",
      latestOfferId: null,
    });
    expect(offer.statusCode).toBe(403);
    expect(offer.json()).toMatchObject({ code: "step_up_required", methods: ["passkey"] });
  });

  it("lists by name with the chip counts and filters by status", async () => {
    const warned = await create({ name: "AAA Heladería Aviso" });
    await adminCall(ctx, staff, "POST", `/businesses/${warned.id}/status`, {
      to: "warned",
      reason: "Precios distintos a los acordados",
      revision: 0,
    });
    const all = (await adminCall(ctx, staff, "GET", "/businesses")).json<BusinessList>();
    // Spec 035 FR-012: the list and the counts read the same rows.
    expect(all.counts.all).toBe(all.items.length);
    expect(all.counts.warned).toBeGreaterThanOrEqual(1);
    expect(all.counts.all).toBe(all.counts.active + all.counts.warned + all.counts.out);
    const names = all.items.map((item) => item.name);
    expect(names).toEqual([...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    const filtered = (
      await adminCall(ctx, staff, "GET", "/businesses?status=warned")
    ).json<BusinessList>();
    expect(filtered.items.every((item) => item.status === "warned")).toBe(true);
    expect(filtered.items.map((item) => item.id)).toContain(warned.id);
    expect(filtered.items.find((item) => item.id === warned.id)).toMatchObject({
      zone: { name: "La Fortuna" },
      missing: ["offer", "photo"],
    });
    const bad = await adminCall(ctx, staff, "GET", "/businesses?status=closed");
    expect(bad.statusCode).toBe(422);
  });

  it("counts exactly the businesses it lists, every business alike (spec 035 D-03, spec 039)", async () => {
    const added = await insertBusiness(db, { name: "AAA Soda Una Red", country: "CR" });
    const all = (await adminCall(ctx, staff, "GET", "/businesses")).json<BusinessList>();
    expect(all.items.map((item) => item.id)).toContain(added);
    expect(all.counts.all).toBe(all.items.length);
    const active = (
      await adminCall(ctx, staff, "GET", "/businesses?status=active")
    ).json<BusinessList>();
    expect(active.items.length).toBe(all.counts.active);
    // Spec 039 FR-001: «Incluir demo» is gone, so its query parameter is refused.
    expect((await adminCall(ctx, staff, "GET", "/businesses?includeDemo=true")).statusCode).toBe(
      422,
    );
  });

  it("gives each row its offer, reason, photo and month's sales, and the detail its money (spec 039)", async () => {
    const shop = await insertBusiness(db, {
      name: "AAA Cafetería Dibujo",
      country: "CR",
      latitude: 10.4713,
      longitude: -84.6453,
      discountBp: 1500,
    });
    await db.query(`UPDATE business SET status = 'warned', status_reason = $2 WHERE id = $1`, [
      shop,
      "No registró 3 compras",
    ]);
    const all = (await adminCall(ctx, staff, "GET", "/businesses")).json<BusinessList>();
    expect(all.month).toMatch(/^\d{4}-\d{2}$/);
    // The helper's offer: 15 % off, 5 % for Guidesk and 3 % for the host, so the business pays 8 %.
    expect(all.items.find((item) => item.id === shop)).toMatchObject({
      status: "warned",
      statusReason: "No registró 3 compras",
      offer: { guestDiscountBp: 1500, businessPaysBp: 800 },
      photoUrl: null,
      monthSalesCrc: 0,
      missing: ["photo"],
    });
    const fresh = await create({ name: "AAA Cafetería Sin Oferta" });
    const listed = (await adminCall(ctx, staff, "GET", "/businesses")).json<BusinessList>();
    expect(listed.items.find((item) => item.id === fresh.id)).toMatchObject({
      offer: null,
      statusReason: null,
    });

    const before = (
      await adminCall(ctx, staff, "GET", `/businesses/${shop}`)
    ).json<BusinessDetail>();
    expect(before.sales).toEqual({
      month: all.month,
      salesCrc: 0,
      purchases: 0,
      commissionCrc: 0,
    });
    expect(before.lastStatement).toBeNull();
    for (const [month, status, paidOn] of [
      ["2022-10", "paid", "2022-11-08"],
      ["2022-11", "sent", null],
    ] as const) {
      await db.query(
        `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc,
           commission_crc, credits_crc, total_crc, invoice_reference, status, due_on, paid_on,
           paid_method)
         VALUES ($1, $2, 1, 10000, 800, 0, 800, $3, $4, '2022-12-10', $5, $6)`,
        [
          shop,
          month,
          `SIM-${month}-${shop.slice(0, 8)}`,
          status,
          paidOn,
          paidOn ? "transfer" : null,
        ],
      );
    }
    const after = (
      await adminCall(ctx, staff, "GET", `/businesses/${shop}`)
    ).json<BusinessDetail>();
    // Spec 039 review: still sent, but past its due day, so it reads overdue as in «Cobros».
    expect(after.lastStatement).toEqual({
      month: "2022-11",
      totalCrc: 800,
      status: "overdue",
      paidOn: null,
    });
  });

  it("follows the status rules, and asks for a fresh passkey to take a business out", async () => {
    const created = await create({ name: "Souvenirs El Volcán", category: "souvenirs" });
    const status = (body: Record<string, unknown>, cookie = staff) =>
      adminCall(ctx, cookie, "POST", `/businesses/${created.id}/status`, body);

    const noReason = await status({ to: "warned", revision: 0 });
    expect(noReason.statusCode).toBe(422);
    expect(noReason.json()).toMatchObject({ fields: { reason: ["required"] } });

    const warned = await status({ to: "warned", reason: "Cobró de más a un huésped", revision: 0 });
    expect(warned.json<BusinessDetail>()).toMatchObject({
      status: "warned",
      statusReason: "Cobró de más a un huésped",
      revision: 1,
    });

    const back = await status({ to: "active", reason: "ignored", revision: 1 });
    expect(back.json<BusinessDetail>()).toMatchObject({ status: "active", statusReason: null });

    const later = await staffAccount(ctx, db, { passkey: true, age: "11 minutes" });
    const notFresh = await status({ to: "out", reason: "Cerró", revision: 2 }, later.cookie);
    expect(notFresh.statusCode).toBe(403);
    expect(notFresh.json()).toMatchObject({ code: "step_up_required", methods: ["passkey"] });

    const out = await status({ to: "out", reason: "Cerró el local", revision: 2 });
    expect(out.json<BusinessDetail>()).toMatchObject({ status: "out", revision: 3 });

    const invalid = await status({ to: "warned", reason: "Aviso", revision: 3 });
    expect(invalid.statusCode).toBe(409);
    expect(invalid.json()).toMatchObject({ code: "invalid_transition" });

    const again = await status({ to: "active", revision: 3 });
    const detail = again.json<BusinessDetail>();
    expect(detail.status).toBe("active");
    expect(detail.history.slice(0, 2)).toEqual([
      expect.objectContaining({
        action: "business.status_changed",
        status: "active",
        reason: null,
      }),
      expect.objectContaining({
        action: "business.status_changed",
        status: "out",
        reason: "Cerró el local",
      }),
    ]);
    const changes = (await records(created.id)).filter(
      (row) => row.action === "business.status_changed",
    );
    expect(changes).toHaveLength(4);
    expect(changes[2]).toMatchObject({
      before: { status: "active", reason: null },
      after: { status: "out", reason: "Cerró el local" },
    });
  });

  it("refuses invalid links, phones, hours, dates, districts and pins", async () => {
    const refused = async (overrides: Partial<BusinessInput>) => {
      const response = await adminCall(ctx, staff, "POST", "/businesses", input(overrides));
      expect(response.statusCode, response.body).toBe(422);
      return response.json<{ code: string; fields?: Record<string, string[]> }>();
    };
    expect(
      (
        await refused({
          links: { instagram: "https://evil.example/x", tiktok: null, website: null },
        })
      ).fields,
    ).toEqual({ "links.instagram": ["invalid_link"] });
    expect(
      (await refused({ links: { instagram: null, tiktok: null, website: "http://example.com" } }))
        .fields,
    ).toEqual({ "links.website": ["invalid_link"] });
    expect(
      (
        await refused({
          booking: { enabled: true, whatsapp: "12", asksTime: true, asksParty: true },
        })
      ).fields,
    ).toEqual({ "booking.whatsapp": ["invalid_phone"] });
    expect(
      (
        await refused({
          booking: { enabled: true, whatsapp: null, asksTime: true, asksParty: true },
        })
      ).fields,
    ).toEqual({ "booking.whatsapp": ["required"] });
    expect(
      (
        await refused({
          hours: {
            ...CLOSED,
            tue: [
              { open: "08:00", close: "12:00" },
              { open: "11:00", close: "15:00" },
            ],
          },
        })
      ).fields,
    ).toEqual({ "hours.tue": ["overlap"] });
    expect((await refused({ contractSignedOn: "2999-01-01" })).fields).toEqual({
      contractSignedOn: ["in_future"],
    });
    // A bad distrito is reported with the other fields, under its own name.
    expect(
      (
        await refused({
          address: { districtCode: "99999", line1: null, postalCode: null },
          links: { instagram: "http://example.com", tiktok: null, website: null },
        })
      ).fields,
    ).toEqual({
      "address.districtCode": ["unknown_district"],
      "links.instagram": ["invalid_link"],
    });
    expect((await refused({ pin: { latitude: 100, longitude: -84 } })).code).toBe(
      "validation_failed",
    );
    // Spec 028 FR-008b: the zone comes from the pin, so a zone in the body is refused.
    expect((await refused({ zoneId: zoneId } as unknown as Partial<BusinessInput>)).code).toBe(
      "validation_failed",
    );
  });

  it("gives the zone the pin falls in, or none (spec 028 FR-008)", async () => {
    const inArenal = await create({
      name: "Soda Tilarán",
      address: null,
      pin: { latitude: 10.471, longitude: -84.969 },
    });
    expect(inArenal.zone).toEqual({ id: otherZoneId, name: "Prueba Arenal" });
    const outside = await create({
      name: "Soda Escazú",
      address: { districtCode: "10201", line1: null, postalCode: null },
      pin: { latitude: 9.918, longitude: -84.139 },
    });
    expect(outside.zone).toBeNull();
    const noPin = await create({ name: "Soda Sin Pin", pin: null });
    expect(noPin.zone).toBeNull();
    const list = await adminCall(ctx, staff, "GET", "/businesses?status=all");
    const items = list.json<BusinessList>().items;
    expect(items.find((item) => item.id === inArenal.id)?.zone?.name).toBe("Prueba Arenal");
    expect(items.find((item) => item.id === outside.id)?.zone).toBeNull();
    expect(items.find((item) => item.id === noPin.id)?.zone).toBeNull();
  });

  it("lists zones with their prefix and circle", async () => {
    const response = await adminCall(ctx, staff, "GET", "/zones");
    expect(response.statusCode).toBe(200);
    const zones = response.json<AdminZone[]>();
    expect(zones.find((z) => z.id === zoneId)).toMatchObject({
      name: "La Fortuna",
      codePrefix: "LF",
      center: { latitude: 10.47089, longitude: -84.64535 },
      radiusKm: 10,
    });
    expect(zones.find((z) => z.id === otherZoneId)).toMatchObject({
      codePrefix: "PAX",
      center: { latitude: 10.47, longitude: -84.97 },
      radiusKm: 5,
    });
  });

  it("answers not found for unknown and malformed IDs alike", async () => {
    const unknown = await adminCall(
      ctx,
      staff,
      "GET",
      "/businesses/00000000-0000-4000-8000-000000000000",
    );
    const malformed = await adminCall(ctx, staff, "GET", "/businesses/not-an-id");
    expect(unknown.statusCode).toBe(404);
    expect(malformed.statusCode).toBe(404);
    expect(malformed.json()).toEqual(unknown.json());
  });
});
