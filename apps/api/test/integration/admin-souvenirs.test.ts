import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { SouvenirList, SouvenirShop, SouvenirView } from "@guidesk/contracts";
import { adminCall, minimalBusiness, staffAccount } from "./admin-helpers.js";
import { systemQuery } from "./helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * The souvenir catalog API (spec 027 T043, FR-028): only Souvenirs shops that are not out, the
 * points and cost bounds, pausing, `shop_out`, the revision, the photo, and one record per write.
 * Fictional shops and souvenirs.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff = "";
let shopId = "";
let soda = "";

async function shop(name: string): Promise<string> {
  const id = await minimalBusiness(ctx, db, staff, name);
  await db.query(`UPDATE business SET category = 'souvenirs' WHERE id = $1`, [id]);
  return id;
}

function input(overrides: Record<string, unknown> = {}) {
  return {
    shopId,
    name: "Taza de cerámica",
    points: 120,
    costCrc: 2500,
    active: true,
    imageId: null,
    ...overrides,
  };
}

async function create(overrides: Record<string, unknown> = {}): Promise<SouvenirView> {
  const response = await adminCall(ctx, staff, "POST", "/souvenirs", input(overrides));
  expect(response.statusCode, response.body).toBe(201);
  return response.json<SouvenirView>();
}

async function records(souvenirId: string) {
  const { rows } = await db.query<{
    action: string;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
  }>(
    `SELECT action, before, after FROM admin_action
      WHERE target_kind = 'souvenir' AND target_id = $1 ORDER BY created_at, id`,
    [souvenirId],
  );
  return rows;
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = (await staffAccount(ctx, db, { passkey: true })).cookie;
  shopId = await shop("Artesanías La Fortuna");
  soda = await minimalBusiness(ctx, db, staff, "Soda Típica");
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("admin souvenirs (T043)", () => {
  it("offers only Souvenirs shops that are not out, and creates a souvenir in one", async () => {
    const closed = await shop("Tienda Cerrada");
    await db.query(`UPDATE business SET status = 'out', status_reason = 'Cerró' WHERE id = $1`, [
      closed,
    ]);
    const shops = (await adminCall(ctx, staff, "GET", "/souvenirs/shops")).json<SouvenirShop[]>();
    const ids = shops.map((item) => item.id);
    expect(ids).toContain(shopId);
    expect(ids).not.toContain(closed);
    expect(ids).not.toContain(soda);

    const created = await create();
    expect(created).toMatchObject({
      name: "Taza de cerámica",
      shop: { id: shopId, name: "Artesanías La Fortuna", status: "active" },
      points: 120,
      costCrc: 2500,
      active: true,
      imageUrl: null,
      revision: 0,
    });
    expect(await records(created.id)).toEqual([
      {
        action: "souvenir.created",
        before: null,
        after: expect.objectContaining({ points: 120, costCrc: 2500, active: true }),
      },
    ]);
    const listed = (await adminCall(ctx, staff, "GET", "/souvenirs")).json<SouvenirList>();
    expect(listed.items.map((item) => item.id)).toContain(created.id);
    expect(listed.truncated).toBe(false);

    for (const other of [soda, closed]) {
      const refused = await adminCall(ctx, staff, "POST", "/souvenirs", input({ shopId: other }));
      expect(refused.statusCode).toBe(422);
      expect(refused.json()).toMatchObject({ fields: { shopId: ["not_a_shop"] } });
    }
  });

  it("refuses points and costs outside their bounds or not whole", async () => {
    for (const bad of [
      { points: 0 },
      { points: 100_001 },
      { points: 1.5 },
      { costCrc: 0 },
      { costCrc: 1_000_001 },
      { costCrc: 2500.5 },
      { name: "" },
    ]) {
      const refused = await adminCall(ctx, staff, "POST", "/souvenirs", input(bad));
      expect(refused.statusCode, JSON.stringify(bad)).toBe(422);
    }
    await create({ name: "Llavero", points: 100_000, costCrc: 1_000_000 });
  });

  it("pauses and edits with the revision, recording before and after", async () => {
    const created = await create({ name: "Camiseta Arenal" });
    const paused = await adminCall(ctx, staff, "PUT", `/souvenirs/${created.id}`, {
      ...input({ name: "Camiseta Arenal", active: false, costCrc: 3000 }),
      revision: 0,
    });
    expect(paused.statusCode, paused.body).toBe(200);
    expect(paused.json<SouvenirView>()).toMatchObject({
      active: false,
      costCrc: 3000,
      revision: 1,
    });
    const stale = await adminCall(ctx, staff, "PUT", `/souvenirs/${created.id}`, {
      ...input({ name: "Camiseta Arenal" }),
      revision: 0,
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ code: "version_conflict" });
    const [, updated] = await records(created.id);
    expect(updated).toMatchObject({
      action: "souvenir.updated",
      before: { costCrc: 2500, active: true },
      after: { costCrc: 3000, active: false },
    });
  });

  it("keeps a souvenir's shop once it is out, paused, and refuses to activate it", async () => {
    const leaving = await shop("Tienda Volcán");
    const created = await create({ shopId: leaving, name: "Imán" });
    await db.query(`UPDATE business SET status = 'out', status_reason = 'Cerró' WHERE id = $1`, [
      leaving,
    ]);
    const listed = (await adminCall(ctx, staff, "GET", "/souvenirs")).json<SouvenirList>();
    expect(listed.items.find((item) => item.id === created.id)?.shop.status).toBe("out");
    const active = await adminCall(ctx, staff, "PUT", `/souvenirs/${created.id}`, {
      ...input({ shopId: leaving, name: "Imán" }),
      revision: 0,
    });
    expect(active.statusCode).toBe(409);
    expect(active.json()).toMatchObject({ code: "shop_out" });
    const paused = await adminCall(ctx, staff, "PUT", `/souvenirs/${created.id}`, {
      ...input({ shopId: leaving, name: "Imán", active: false }),
      revision: 0,
    });
    expect(paused.statusCode, paused.body).toBe(200);
  });

  it("takes a staff photo once, and drops the replaced one", async () => {
    const photo = async () => {
      const response = await adminCall(ctx, staff, "POST", "/images", {
        contentType: "image/jpeg",
        size: 1000,
      });
      expect(response.statusCode, response.body).toBe(201);
      return response.json<{ imageId: string }>().imageId;
    };
    const first = await photo();
    const created = await create({ name: "Postal", imageId: first });
    expect(created.imageId).toBe(first);
    const reused = await adminCall(ctx, staff, "POST", "/souvenirs", input({ imageId: first }));
    expect(reused.json()).toMatchObject({ fields: { imageId: ["unavailable"] } });

    // A double submit: the unique index lets one souvenir have the photo (review D-02).
    const shared = await photo();
    const both = await Promise.all([
      adminCall(ctx, staff, "POST", "/souvenirs", input({ name: "Taza", imageId: shared })),
      adminCall(ctx, staff, "POST", "/souvenirs", input({ name: "Taza", imageId: shared })),
    ]);
    expect(both.map((response) => response.statusCode).sort()).toEqual([201, 422]);
    expect(both.find((response) => response.statusCode === 422)?.json()).toMatchObject({
      fields: { imageId: ["unavailable"] },
    });

    const second = await photo();
    const replaced = await adminCall(ctx, staff, "PUT", `/souvenirs/${created.id}`, {
      ...input({ name: "Postal", imageId: second }),
      revision: 0,
    });
    expect(replaced.json<SouvenirView>().imageId).toBe(second);
    const { rows } = await db.query(`SELECT id FROM network_image WHERE id = $1`, [first]);
    expect(rows).toEqual([]);
  });
});
