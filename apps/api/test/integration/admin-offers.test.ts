import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { BusinessDetail, OfferVersion } from "@guidesk/contracts";
import { adminCall, minimalBusiness, staffAccount } from "./admin-helpers.js";
import { systemQuery } from "./helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * A business's offer (spec 027 T035, FR-022 to FR-025, research R8): versions that never change,
 * a scheduled version replaced before it starts, `offer_changed` on a stale current offer, each
 * bound refused by name, and one admin record per change. Fictional businesses.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff = "";

const RATES = { guestDiscountBp: 1000, guideskCommissionBp: 500, hostCommissionBp: 300 };

function offer(businessId: string, body: Record<string, unknown>) {
  return adminCall(ctx, staff, "POST", `/businesses/${businessId}/offers`, {
    ...RATES,
    conditionEs: "En consumo mayor a ₡10 000",
    ...body,
  });
}

async function detail(businessId: string): Promise<BusinessDetail> {
  return (await adminCall(ctx, staff, "GET", `/businesses/${businessId}`)).json<BusinessDetail>();
}

async function actions(businessId: string): Promise<string[]> {
  const { rows } = await db.query<{ action: string }>(
    `SELECT action FROM admin_action WHERE business_id = $1 AND target_kind = 'offer'
      ORDER BY created_at, id`,
    [businessId],
  );
  return rows.map((row) => row.action);
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = (await staffAccount(ctx, db, { passkey: true })).cookie;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("admin offers (T035)", () => {
  it("saves the first offer, then a change that ends it at the new start", async () => {
    const businessId = await minimalBusiness(ctx, db, staff, "Soda El Volcán");
    const first = await offer(businessId, { currentOfferId: null });
    expect(first.statusCode, first.body).toBe(201);
    const v1 = first.json<OfferVersion>();
    expect(v1).toMatchObject({ ...RATES, businessPaysBp: 800, state: "current", validTo: null });
    expect((await detail(businessId)).missing).not.toContain("offer");

    const second = await offer(businessId, { guestDiscountBp: 1500, currentOfferId: v1.id });
    expect(second.statusCode, second.body).toBe(201);
    const v2 = second.json<OfferVersion>();
    const offers = (await detail(businessId)).offers;
    expect(offers.map((o) => [o.id, o.state])).toEqual([
      [v2.id, "current"],
      [v1.id, "previous"],
    ]);
    expect(offers[1]!.validTo).toBe(v2.validFrom);
    expect(await actions(businessId)).toEqual(["offer.version_created", "offer.version_created"]);
  });

  it("refuses a save made on a stale current offer", async () => {
    const businessId = await minimalBusiness(ctx, db, staff, "Tours Río Fortuna");
    const v1 = (await offer(businessId, { currentOfferId: null })).json<OfferVersion>();
    await offer(businessId, { currentOfferId: v1.id });
    const stale = await offer(businessId, { guestDiscountBp: 2000, currentOfferId: v1.id });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ code: "offer_changed" });
    const none = await offer(businessId, { currentOfferId: null });
    expect(none.json()).toMatchObject({ code: "offer_changed" });
  });

  it("replaces a scheduled version, which becomes current when its time comes", async () => {
    const businessId = await minimalBusiness(ctx, db, staff, "Souvenirs Arenal");
    const v1 = (await offer(businessId, { currentOfferId: null })).json<OfferVersion>();
    const later = new Date(Date.now() + 86_400_000).toISOString();
    const scheduled = await offer(businessId, { validFrom: later, currentOfferId: v1.id });
    expect(scheduled.json<OfferVersion>()).toMatchObject({ state: "scheduled" });

    const soon = new Date(Date.now() + 1500).toISOString();
    const replacing = await offer(businessId, {
      guestDiscountBp: 1200,
      validFrom: soon,
      currentOfferId: v1.id,
    });
    expect(replacing.statusCode, replacing.body).toBe(201);
    const v3 = replacing.json<OfferVersion>();
    expect((await detail(businessId)).offers.map((o) => [o.id, o.state])).toEqual([
      [v3.id, "scheduled"],
      [v1.id, "current"],
    ]);
    expect(await actions(businessId)).toEqual([
      "offer.version_created",
      "offer.version_created",
      "offer.version_cancelled",
      "offer.version_created",
    ]);

    await new Promise((resolve) => setTimeout(resolve, 2000));
    expect((await detail(businessId)).offers.map((o) => [o.id, o.state])).toEqual([
      [v3.id, "current"],
      [v1.id, "previous"],
    ]);
  });

  it("refuses every bound by its rule", async () => {
    const businessId = await minimalBusiness(ctx, db, staff, "Restaurante Lava");
    const cases: [Record<string, unknown>, Record<string, string[]>][] = [
      [{ guestDiscountBp: 0 }, { guestDiscountBp: ["discount_min"] }],
      [{ guestDiscountBp: 10_001 }, { guestDiscountBp: ["discount_max"] }],
      [
        { guideskCommissionBp: -1, hostCommissionBp: 100 },
        { guideskCommissionBp: ["commission_min"], hostCommissionBp: ["commission_min"] },
      ],
      [{ guideskCommissionBp: 0, hostCommissionBp: 0 }, { commissions: ["commissions_sum_min"] }],
      [
        { guideskCommissionBp: 3000, hostCommissionBp: 2001 },
        { commissions: ["commissions_sum_max"] },
      ],
      [{ validFrom: new Date(Date.now() - 3_600_000).toISOString() }, { validFrom: ["in_past"] }],
    ];
    for (const [body, fields] of cases) {
      const refused = await offer(businessId, { ...body, currentOfferId: null });
      expect(refused.statusCode, JSON.stringify(body)).toBe(422);
      expect(refused.json()).toMatchObject({ code: "validation_failed", fields });
    }
    expect(
      (await offer(businessId, { guestDiscountBp: 10.5, currentOfferId: null })).statusCode,
    ).toBe(422);
    const atMax = await offer(businessId, {
      guideskCommissionBp: 3000,
      hostCommissionBp: 2000,
      currentOfferId: null,
    });
    expect(atMax.statusCode, atMax.body).toBe(201);
    expect(await actions(businessId)).toEqual(["offer.version_created"]);
  });

  it("cancels a scheduled version, never a started one", async () => {
    const businessId = await minimalBusiness(ctx, db, staff, "Canopy Bosque");
    const v1 = (await offer(businessId, { currentOfferId: null })).json<OfferVersion>();
    const later = new Date(Date.now() + 86_400_000).toISOString();
    const scheduled = (
      await offer(businessId, { validFrom: later, currentOfferId: v1.id })
    ).json<OfferVersion>();

    const started = await adminCall(
      ctx,
      staff,
      "DELETE",
      `/businesses/${businessId}/offers/${v1.id}`,
    );
    expect(started.statusCode).toBe(409);
    expect(started.json()).toMatchObject({ code: "offer_started" });
    const cancelled = await adminCall(
      ctx,
      staff,
      "DELETE",
      `/businesses/${businessId}/offers/${scheduled.id}`,
    );
    expect(cancelled.statusCode, cancelled.body).toBe(204);
    expect((await detail(businessId)).offers.map((o) => o.id)).toEqual([v1.id]);
    const other = await minimalBusiness(ctx, db, staff, "Otro comercio");
    const wrongBusiness = await adminCall(
      ctx,
      staff,
      "DELETE",
      `/businesses/${other}/offers/${v1.id}`,
    );
    expect(wrongBusiness.statusCode).toBe(404);
    expect(await actions(businessId)).toEqual([
      "offer.version_created",
      "offer.version_created",
      "offer.version_cancelled",
    ]);
  });
});
