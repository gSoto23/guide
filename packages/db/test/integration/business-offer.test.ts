import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq } from "drizzle-orm";
import { business, businessOffer, createDb, user, zone, type DbHandle } from "../../src/index.js";

/**
 * Offer versions never change (T006, research R8): a version is never updated, a started one is
 * never deleted, a scheduled one can be; one version per start time. Fictional data.
 */
let handle: DbHandle;
let businessId = "";
const staff = `staff-${randomUUID()}`;

async function expectDbError(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e as { message?: string; cause?: { message?: string } },
  );
  expect(error, "expected the query to fail").toBeDefined();
  expect(`${error?.message ?? ""} ${error?.cause?.message ?? ""}`).toMatch(pattern);
}

const offer = (validFrom: Date) => ({
  businessId,
  guestDiscountBp: 1000,
  guideskCommissionBp: 300,
  hostCommissionBp: 200,
  conditionEs: "Todo el menú",
  validFrom,
  createdBy: staff,
});

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  await handle.db
    .insert(user)
    .values({ id: staff, name: "Staff", email: `${staff}@example.com`, isStaff: true });
  const [z] = await handle.db.select({ id: zone.id }).from(zone).where(eq(zone.slug, "la-fortuna"));
  const [b] = await handle.db
    .insert(business)
    .values({ zoneId: z!.id, name: "Tour Arenal", category: "tours", createdBy: staff })
    .returning({ id: business.id });
  businessId = b!.id;
});

afterAll(async () => {
  await handle.pool.end();
});

describe("business_offer versions (T006)", () => {
  it("refuses any update and the deletion of a started version", async () => {
    const [started] = await handle.db
      .insert(businessOffer)
      .values(offer(new Date(Date.now() - 60_000)))
      .returning({ id: businessOffer.id });
    await expectDbError(
      handle.db
        .update(businessOffer)
        .set({ guestDiscountBp: 2000 })
        .where(eq(businessOffer.id, started!.id)),
      /immutable/,
    );
    await expectDbError(
      handle.db.delete(businessOffer).where(eq(businessOffer.id, started!.id)),
      /immutable/,
    );
  });

  it("lets only the foreign key clear created_by when the staff account goes (0048)", async () => {
    const leaving = `staff-${randomUUID()}`;
    await handle.db
      .insert(user)
      .values({ id: leaving, name: "Staff", email: `${leaving}@example.com`, isStaff: true });
    const [version] = await handle.db
      .insert(businessOffer)
      .values({ ...offer(new Date(Date.now() - 120_000)), createdBy: leaving })
      .returning({ id: businessOffer.id });
    // The owner clearing the column by hand is still an update to a version.
    await expectDbError(
      handle.db
        .update(businessOffer)
        .set({ createdBy: null })
        .where(eq(businessOffer.id, version!.id)),
      /immutable/,
    );
    await handle.db.delete(user).where(eq(user.id, leaving));
    const [kept] = await handle.db
      .select({ createdBy: businessOffer.createdBy, discount: businessOffer.guestDiscountBp })
      .from(businessOffer)
      .where(eq(businessOffer.id, version!.id));
    expect(kept).toEqual({ createdBy: null, discount: 1000 });
  });

  it("deletes a scheduled version", async () => {
    const [scheduled] = await handle.db
      .insert(businessOffer)
      .values(offer(new Date(Date.now() + 86_400_000)))
      .returning({ id: businessOffer.id });
    const removed = await handle.db
      .delete(businessOffer)
      .where(eq(businessOffer.id, scheduled!.id))
      .returning({ id: businessOffer.id });
    expect(removed).toEqual([{ id: scheduled!.id }]);
  });

  it("keeps one version per start time and checks the rates", async () => {
    const at = new Date(Date.now() + 2 * 86_400_000);
    await handle.db.insert(businessOffer).values(offer(at));
    await expectDbError(
      handle.db.insert(businessOffer).values(offer(at)),
      /business_offer_start_uq/,
    );
    const later = new Date(Date.now() + 3 * 86_400_000);
    await expectDbError(
      handle.db.insert(businessOffer).values({ ...offer(later), guestDiscountBp: 0 }),
      /business_offer_discount_range/,
    );
    await expectDbError(
      handle.db
        .insert(businessOffer)
        .values({ ...offer(later), guideskCommissionBp: 3000, hostCommissionBp: 2001 }),
      /business_offer_commissions_range/,
    );
    await expectDbError(
      handle.db
        .insert(businessOffer)
        .values({ ...offer(later), guideskCommissionBp: 0, hostCommissionBp: 0 }),
      /business_offer_commissions_range/,
    );
  });
});
