import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  auditWarning,
  business,
  businessAccess,
  businessOffer,
  codeValidation,
  createDb,
  currentBusinessAccess,
  invoicePhoto,
  purchase,
  redemption,
  withRlsContext,
  type DbHandle,
} from "../../src/index.js";
import {
  aCode,
  aPhoto,
  aPurchase,
  asAccess,
  aValidation,
  expectDbError,
  providerWorld,
  purchaseValues,
  type ProviderWorld,
} from "./provider-fixtures.js";

/**
 * Spec 029 T006 (data model, research R1, SEC-28): a business access reads and writes only its own
 * business's rows; a forged setting or a removed access reads nothing; writes need the business in
 * the network; staff read everything; validations, redemptions and warnings are never changed by
 * the application role, and accesses are never deleted. Fictional data.
 */
let handle: DbHandle;
let world: ProviderWorld;

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  world = await providerWorld(handle);
});

afterAll(async () => {
  await handle.pool.end();
});

describe("the business settings (research R1)", () => {
  it("come from the caller's own access", async () => {
    const seen = await asAccess(world, world.cashier, world.bizA, (tx) =>
      currentBusinessAccess(tx),
    );
    expect(seen).toEqual({
      businessId: world.bizA,
      accessId: world.accessCashier,
      role: "cashier",
    });
    const owner = await asAccess(world, world.owner, world.bizA, (tx) => currentBusinessAccess(tx));
    expect(owner?.role).toBe("owner");
  });

  it("give nothing at a business where the caller has no access", async () => {
    expect(
      await asAccess(world, world.cashier, world.bizB, (tx) => currentBusinessAccess(tx)),
    ).toBeNull();
    expect(
      await asAccess(world, world.host, world.bizA, (tx) => currentBusinessAccess(tx)),
    ).toBeNull();
    expect(
      await asAccess(world, world.staff, world.bizA, (tx) => currentBusinessAccess(tx)),
    ).toBeNull();
  });

  it("ignore forged settings", async () => {
    const code = await aCode(world);
    await aValidation(world, code);
    const rows = await withRlsContext(handle.db, { userId: world.otherCashier }, async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.business_id', ${world.bizA}, true),
          set_config('app.business_access_id', ${world.accessCashier}, true),
          set_config('app.business_role', 'owner', true)`,
      );
      return tx.select({ id: codeValidation.id }).from(codeValidation);
    });
    expect(rows).toEqual([]);
  });
});

describe("business rows (SEC-28)", () => {
  it("are read only by the business's accesses", async () => {
    const code = await aCode(world);
    const bought = await aPurchase(world, code, 12_000);
    const own = await asAccess(world, world.owner, world.bizA, (tx) =>
      tx.select({ id: purchase.id }).from(purchase).where(eq(purchase.id, bought.id)),
    );
    expect(own).toHaveLength(1);
    const other = await asAccess(world, world.otherCashier, world.bizB, async (tx) => ({
      purchases: await tx
        .select({ id: purchase.id })
        .from(purchase)
        .where(eq(purchase.id, bought.id)),
      validations: await tx
        .select({ id: codeValidation.id })
        .from(codeValidation)
        .where(eq(codeValidation.id, bought.validationId)),
      photos: await tx
        .select({ id: invoicePhoto.id })
        .from(invoicePhoto)
        .where(eq(invoicePhoto.validationId, bought.validationId)),
      business: await tx
        .select({ id: business.id })
        .from(business)
        .where(eq(business.id, world.bizA)),
      offers: await tx
        .select({ id: businessOffer.id })
        .from(businessOffer)
        .where(eq(businessOffer.businessId, world.bizA)),
    }));
    expect(other).toEqual({ purchases: [], validations: [], photos: [], business: [], offers: [] });
  });

  it("let an access see its own business and offer", async () => {
    const seen = await asAccess(world, world.cashier, world.bizA, async (tx) => ({
      business: await tx.select({ id: business.id }).from(business),
      offers: await tx.select({ id: businessOffer.id }).from(businessOffer),
    }));
    expect(seen.business.map((row) => row.id)).toEqual([world.bizA]);
    expect(seen.offers.map((row) => row.id)).toEqual([world.offerA]);
  });

  it("are written only as the caller's own access of its own business", async () => {
    const code = await aCode(world);
    const insert = (values: Partial<typeof codeValidation.$inferInsert>) =>
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.insert(codeValidation).values({
          businessId: world.bizA,
          businessAccessId: world.accessCashier,
          benefitCodeId: code.id,
          workspaceId: world.ws,
          code: code.code,
          result: "valid",
          offerId: world.offerA,
          ...values,
        }),
      );
    await insert({});
    await expectDbError(insert({ businessAccessId: world.accessOwner }), /row-level security/);
    await expectDbError(
      insert({ businessId: world.bizB, offerId: null, businessAccessId: world.accessCashier }),
      /row-level security/,
    );
  });

  it("are not written while the business is out of the network", async () => {
    const [shop] = await handle.db
      .insert(business)
      .values({
        name: "Fuera",
        category: "food",
        latitude: 10.4755,
        longitude: -84.6185,
        status: "out",
        statusReason: "Contrato terminado",
        createdBy: world.staff,
      })
      .returning({ id: business.id });
    const [access] = await handle.db
      .insert(businessAccess)
      .values({ businessId: shop!.id, email: `${world.cashier}@example.com`, role: "cashier" })
      .returning({ id: businessAccess.id });
    await expectDbError(
      asAccess(world, world.cashier, shop!.id, (tx) =>
        tx.insert(codeValidation).values({
          businessId: shop!.id,
          businessAccessId: access!.id,
          typedCode: "nada",
          result: "unknown",
        }),
      ),
      /row-level security/,
    );
    // Its past rows stay readable (US1 scenario 5).
    const seen = await asAccess(world, world.cashier, shop!.id, (tx) =>
      tx.select({ id: business.id }).from(business),
    );
    expect(seen).toHaveLength(1);
  });

  it("disappear for an access once staff remove it (FR-008)", async () => {
    const [access] = await handle.db
      .insert(businessAccess)
      .values({
        businessId: world.bizA,
        email: `temp-${randomUUID()}@example.com`,
        role: "cashier",
      })
      .returning({ id: businessAccess.id, email: businessAccess.email });
    const userId = access!.email.replace("@example.com", "");
    await handle.db.execute(
      sql`INSERT INTO "user" (id, name, email, email_verified) VALUES (${userId}, ${userId}, ${access!.email}, true)`,
    );
    expect(
      await asAccess(world, userId, world.bizA, (tx) => currentBusinessAccess(tx)),
    ).not.toBeNull();
    await handle.db
      .update(businessAccess)
      .set({ status: "removed", removedAt: new Date() })
      .where(eq(businessAccess.id, access!.id));
    expect(await asAccess(world, userId, world.bizA, (tx) => currentBusinessAccess(tx))).toBeNull();
    const rows = await asAccess(world, userId, world.bizA, (tx) =>
      tx.select({ id: codeValidation.id }).from(codeValidation),
    );
    expect(rows).toEqual([]);
  });

  it("need a verified email", async () => {
    const userId = `unverified-${randomUUID()}`;
    await handle.db.execute(
      sql`INSERT INTO "user" (id, name, email, email_verified) VALUES (${userId}, ${userId}, ${`${userId}@example.com`}, false)`,
    );
    await handle.db
      .insert(businessAccess)
      .values({ businessId: world.bizA, email: `${userId}@example.com`, role: "cashier" });
    expect(await asAccess(world, userId, world.bizA, (tx) => currentBusinessAccess(tx))).toBeNull();
  });
});

describe("staff and the application role", () => {
  it("staff read every business's rows", async () => {
    const code = await aCode(world);
    const bought = await aPurchase(world, code, 5_000);
    const seen = await withRlsContext(handle.db, { userId: world.staff }, (tx) =>
      tx.select({ id: purchase.id }).from(purchase).where(eq(purchase.id, bought.id)),
    );
    expect(seen).toHaveLength(1);
  });

  it("validations and redemptions are never changed, accesses never deleted", async () => {
    const code = await aCode(world);
    const validationId = await aValidation(world, code);
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx
          .update(codeValidation)
          .set({ result: "expired" })
          .where(eq(codeValidation.id, validationId)),
      ),
      /permission denied|immutable/,
    );
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.delete(redemption).where(eq(redemption.businessId, world.bizA)),
      ),
      /permission denied/,
    );
    await expectDbError(
      withRlsContext(handle.db, { userId: world.staff }, (tx) =>
        tx.delete(businessAccess).where(eq(businessAccess.id, world.accessOther)),
      ),
      /permission denied/,
    );
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.insert(auditWarning).values({ rule: "access_locked", businessId: world.bizA }),
      ),
      /permission denied/,
    );
  });

  it("a business cannot read audit warnings", async () => {
    await handle.db.insert(auditWarning).values({ rule: "access_locked", businessId: world.bizA });
    const seen = await asAccess(world, world.owner, world.bizA, (tx) =>
      tx.select({ id: auditWarning.id }).from(auditWarning),
    );
    expect(seen).toEqual([]);
  });

  it("a photo of another business cannot be attached to a purchase", async () => {
    const code = await aCode(world);
    const validationId = await aValidation(world, code);
    const foreignValidation = await aValidation(world, code, {
      businessId: world.bizB,
      access: world.accessOther,
      offerId: null,
    });
    const photo = await aPhoto(world, foreignValidation, world.bizB, world.accessOther);
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.insert(purchase).values(purchaseValues(world, validationId, photo, 9_000)),
      ),
      /photo_not_found/,
    );
  });
});
