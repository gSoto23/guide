import { randomUUID } from "node:crypto";
import { commissionCrc } from "@guidesk/domain";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  auditWarning,
  benefitCode,
  businessOffer,
  codeValidation,
  createDb,
  pointsEntry,
  property,
  purchase,
  redemption,
  redemptionItem,
  souvenir,
  stay,
  workspace,
  type DbHandle,
} from "../../src/index.js";
import {
  aCode,
  aPhoto,
  aPurchase,
  asAccess,
  aValidation,
  balance,
  expectDbError,
  providerWorld,
  purchaseValues,
  type ProviderWorld,
} from "./provider-fixtures.js";

/**
 * Spec 029 T007 (data model, research R5 to R7, R10): the purchase and redemption triggers take
 * the snapshot from the validation, refuse what SEC-23 forbids, keep the ledger right through
 * corrections, cancellations and races, and let the purges delete codes while the money rows
 * stay. Fictional data.
 */
let handle: DbHandle;
let world: ProviderWorld;

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 8 });
  world = await providerWorld(handle);
});

afterAll(async () => {
  await handle.pool.end();
});

const register = (validationId: string, photoId: string, total: number, deviceTime?: Date) =>
  asAccess(world, world.cashier, world.bizA, (tx) =>
    tx
      .insert(purchase)
      .values(purchaseValues(world, validationId, photoId, total, deviceTime ? { deviceTime } : {}))
      .returning(),
  ).then((rows) => rows[0]!);

const ago = (ms: number) => new Date(Date.now() - ms);
const HOUR = 60 * 60 * 1000;

describe("registering a purchase (FR-015, FR-018, FR-019)", () => {
  it("copies the code, workspace and offer from the validation and credits floor(total/1000)", async () => {
    const code = await aCode(world);
    const validationId = await aValidation(world, code);
    const row = await register(validationId, await aPhoto(world, validationId), 18_500);
    expect(row).toMatchObject({
      benefitCodeId: code.id,
      workspaceId: world.ws,
      code: code.code,
      offerId: world.offerA,
      guestDiscountBp: 1000,
      guideskCommissionBp: 300,
      hostCommissionBp: 200,
      guideskCommissionCrc: commissionCrc(18_500, 300),
      hostCommissionCrc: commissionCrc(18_500, 200),
    });
    expect(await balance(world, code.id)).toBe(18);
    const entries = await handle.db
      .select({ source: pointsEntry.source, purchaseId: pointsEntry.purchaseId })
      .from(pointsEntry)
      .where(eq(pointsEntry.benefitCodeId, code.id));
    expect(entries).toEqual([{ source: "purchase", purchaseId: row.id }]);
  });

  it("rounds each generated commission half up like the domain", async () => {
    for (const total of [1, 15, 16, 999, 30_000, 4_999_999]) {
      const code = await aCode(world);
      const { id } = await aPurchase(world, code, total);
      const [row] = await handle.db.select().from(purchase).where(eq(purchase.id, id));
      expect(row!.guideskCommissionCrc).toBe(commissionCrc(total, 300));
      expect(row!.hostCommissionCrc).toBe(commissionCrc(total, 200));
    }
  });

  it("computes commissions at ₡5,000,000 with the largest rates an offer allows (bigint)", async () => {
    // 5 000 000 × 5 000 bp is 2.5 × 10¹⁰, past `integer`: the multiplication runs in bigint.
    const rates = [
      { guidesk: 5000, host: 0 },
      { guidesk: 4999, host: 1 },
      { guidesk: 0, host: 5000 },
    ];
    for (const [index, rate] of rates.entries()) {
      const [offer] = await handle.db
        .insert(businessOffer)
        .values({
          businessId: world.bizA,
          guestDiscountBp: 1000,
          guideskCommissionBp: rate.guidesk,
          hostCommissionBp: rate.host,
          conditionEs: "En toda la cuenta",
          // Older than offer A, so A stays the business's current offer for the other tests.
          validFrom: new Date(Date.now() - (index + 2) * 24 * HOUR),
        })
        .returning({ id: businessOffer.id });
      const code = await aCode(world);
      const validationId = await aValidation(world, code, { offerId: offer!.id });
      const [row] = await handle.db
        .insert(purchase)
        .values(purchaseValues(world, validationId, await aPhoto(world, validationId), 5_000_000))
        .returning();
      expect(row).toMatchObject({
        guideskCommissionBp: rate.guidesk,
        hostCommissionBp: rate.host,
        guideskCommissionCrc: commissionCrc(5_000_000, rate.guidesk),
        hostCommissionCrc: commissionCrc(5_000_000, rate.host),
      });
      // A correction recomputes the generated columns with the same arithmetic.
      const [corrected] = await handle.db
        .update(purchase)
        .set({ totalCrc: 4_999_999 })
        .where(eq(purchase.id, row!.id))
        .returning();
      expect(corrected!.guideskCommissionCrc).toBe(commissionCrc(4_999_999, rate.guidesk));
      expect(corrected!.hostCommissionCrc).toBe(commissionCrc(4_999_999, rate.host));
    }
  });

  it("gives no points under ₡1,000", async () => {
    const code = await aCode(world);
    await aPurchase(world, code, 999);
    expect(await balance(world, code.id)).toBe(0);
  });

  it("refuses an invalid, offer-less, expired or other business's validation", async () => {
    const code = await aCode(world);
    const [unknown] = await handle.db
      .insert(codeValidation)
      .values({
        businessId: world.bizA,
        businessAccessId: world.accessCashier,
        typedCode: "LF-0000",
        result: "unknown",
      })
      .returning({ id: codeValidation.id });
    await expectDbError(
      register(unknown!.id, await aPhoto(world, unknown!.id), 5_000),
      /validation_not_valid/,
    );
    const noOffer = await aValidation(world, code, { offerId: null });
    await expectDbError(register(noOffer, await aPhoto(world, noOffer), 5_000), /no_offer/);
    const old = await aValidation(world, code, { at: ago(25 * HOUR) });
    await expectDbError(register(old, await aPhoto(world, old), 5_000), /validation_expired/);
    const foreign = await aValidation(world, code, {
      businessId: world.bizB,
      access: world.accessOther,
    });
    await expectDbError(
      register(foreign, await aPhoto(world, foreign, world.bizB, world.accessOther), 5_000),
      /validation_not_found/,
    );
  });

  it("refuses a photo of another validation and a missing location", async () => {
    const code = await aCode(world);
    const first = await aValidation(world, code);
    const second = await aValidation(world, code);
    await expectDbError(register(first, await aPhoto(world, second), 5_000), /photo_not_found/);
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.insert(purchase).values({
          ...purchaseValues(world, first, "00000000-0000-4000-8000-000000000000", 5_000),
          invoicePhotoId: randomUUID(),
        }),
      ),
      /photo_not_found/,
    );
    const photo = await aPhoto(world, first);
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.insert(purchase).values({
          ...purchaseValues(world, first, photo, 5_000),
          latitude: null,
          longitude: null,
          accuracyM: null,
        }),
      ),
      /location_required|purchase_location_shape/,
    );
  });

  it("keeps one live purchase per validation, and a cancelled one frees it", async () => {
    const code = await aCode(world);
    const validationId = await aValidation(world, code);
    const photo = await aPhoto(world, validationId);
    const first = await register(validationId, photo, 10_000);
    await expectDbError(register(validationId, photo, 10_000), /purchase_live_validation_uq/);
    await asAccess(world, world.cashier, world.bizA, (tx) =>
      tx.update(purchase).set({ cancelledAt: new Date() }).where(eq(purchase.id, first.id)),
    );
    const again = await register(validationId, photo, 11_000);
    expect(again.id).not.toBe(first.id);
    expect(await balance(world, code.id)).toBe(11);
  });

  it("clamps a phone clock far ahead and flags it, and flags one before the validation", async () => {
    const code = await aCode(world);
    const validationId = await aValidation(world, code);
    const ahead = await register(
      validationId,
      await aPhoto(world, validationId),
      2_000,
      new Date(Date.now() + 2 * HOUR),
    );
    expect(ahead.deviceTime.getTime()).toBe(ahead.receivedAt.getTime() + 5 * 60 * 1000);
    const second = await aValidation(world, code);
    const behind = await register(second, await aPhoto(world, second), 2_000, ago(HOUR));
    const warnings = await handle.db
      .select({ purchaseId: auditWarning.purchaseId })
      .from(auditWarning)
      .where(
        and(eq(auditWarning.rule, "device_time_odd"), eq(auditWarning.benefitCodeId, code.id)),
      );
    expect(warnings.map((row) => row.purchaseId).sort()).toEqual([ahead.id, behind.id].sort());
  });
});

describe("corrections and cancellations (FR-020)", () => {
  it("move the ledger by the difference, then give back what is left", async () => {
    const code = await aCode(world);
    const validationId = await aValidation(world, code);
    const row = await register(validationId, await aPhoto(world, validationId), 18_000);
    const correct = (values: Partial<typeof purchase.$inferInsert>) =>
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.update(purchase).set(values).where(eq(purchase.id, row.id)).returning(),
      ).then((rows) => rows[0]!);
    const corrected = await correct({ totalCrc: 12_000 });
    expect(corrected.correctedAt).not.toBeNull();
    expect(corrected.guideskCommissionCrc).toBe(360);
    expect(await balance(world, code.id)).toBe(12);
    await correct({ totalCrc: 25_000 });
    expect(await balance(world, code.id)).toBe(25);
    await correct({ cancelledAt: new Date() });
    expect(await balance(world, code.id)).toBe(0);
    await expectDbError(correct({ totalCrc: 9_000 }), /purchase_cancelled/);
  });

  it("are open to the registering access and the Dueño, not another Caja", async () => {
    const code = await aCode(world);
    const { id } = await aPurchase(world, code, 8_000);
    const byOwner = await asAccess(world, world.owner, world.bizA, (tx) =>
      tx
        .update(purchase)
        .set({ totalCrc: 7_000 })
        .where(eq(purchase.id, id))
        .returning({ id: purchase.id }),
    );
    expect(byOwner).toHaveLength(1);
    const userId = `caja-${randomUUID()}`;
    await handle.db.execute(
      sql`INSERT INTO "user" (id, name, email, email_verified) VALUES (${userId}, ${userId}, ${`${userId}@example.com`}, true)`,
    );
    await handle.db.execute(
      sql`INSERT INTO business_access (business_id, email, role) VALUES (${world.bizA}, ${`${userId}@example.com`}, 'cashier')`,
    );
    const byOther = await asAccess(world, userId, world.bizA, (tx) =>
      tx
        .update(purchase)
        .set({ totalCrc: 1_000 })
        .where(eq(purchase.id, id))
        .returning({ id: purchase.id }),
    );
    expect(byOther).toEqual([]);
  });

  it("close 30 minutes after arrival", async () => {
    const code = await aCode(world);
    const { id } = await aPurchase(world, code, 8_000);
    await handle.db
      .update(purchase)
      .set({ receivedAt: ago(31 * 60 * 1000) })
      .where(eq(purchase.id, id));
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.update(purchase).set({ totalCrc: 1_000 }).where(eq(purchase.id, id)),
      ),
      /correction_closed/,
    );
  });

  it("never touch the snapshot, location or times", async () => {
    const code = await aCode(world);
    const { id } = await aPurchase(world, code, 8_000);
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.update(purchase).set({ hostCommissionBp: 0 }).where(eq(purchase.id, id)),
      ),
      /permission denied/,
    );
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.update(purchase).set({ latitude: 0 }).where(eq(purchase.id, id)),
      ),
      /permission denied/,
    );
  });

  it("take at most the balance and record the shortfall", async () => {
    const code = await aCode(world);
    const validationId = await aValidation(world, code);
    const row = await register(validationId, await aPhoto(world, validationId), 50_000);
    await redeem(code, 40);
    expect(await balance(world, code.id)).toBe(10);
    await asAccess(world, world.cashier, world.bizA, (tx) =>
      tx.update(purchase).set({ totalCrc: 5_000 }).where(eq(purchase.id, row.id)),
    );
    expect(await balance(world, code.id)).toBe(0);
    const [warning] = await handle.db
      .select({ detail: auditWarning.detail })
      .from(auditWarning)
      .where(and(eq(auditWarning.rule, "points_shortfall"), eq(auditWarning.purchaseId, row.id)));
    expect(warning?.detail).toEqual({ missingPoints: 35 });
  });
});

async function aSouvenir(points: number, shopId = world.bizB): Promise<string> {
  const [row] = await handle.db
    .insert(souvenir)
    .values({
      shopId,
      name: `Taza ${points}`,
      points,
      costCrc: points * 50,
      createdBy: world.staff,
    })
    .returning({ id: souvenir.id });
  return row!.id;
}

/** A redemption of `points` at shop B by its cashier, through the app role. */
async function redeem(code: { id: string; code: string }, points: number): Promise<string> {
  const souvenirId = await aSouvenir(points);
  const validationId = await aValidation(world, code, {
    businessId: world.bizB,
    access: world.accessOther,
    offerId: null,
  });
  return asAccess(world, world.otherCashier, world.bizB, async (tx) => {
    const [row] = await tx
      .insert(redemption)
      .values({
        businessId: world.bizB,
        validationId,
        code: "XX-2222-2222",
        businessAccessId: world.accessOther,
        points,
        costCrc: points * 50,
      })
      .returning({ id: redemption.id });
    await tx.insert(redemptionItem).values({
      redemptionId: row!.id,
      souvenirId,
      name: "x",
      points: 1,
      costCrc: 1,
    });
    return row!.id;
  });
}

describe("redemptions (FR-030, FR-031)", () => {
  it("debit the ledger and copy the souvenir", async () => {
    const code = await aCode(world);
    await aPurchase(world, code, 120_000);
    const id = await redeem(code, 80);
    expect(await balance(world, code.id)).toBe(40);
    const items = await handle.db
      .select({
        name: redemptionItem.name,
        points: redemptionItem.points,
        cost: redemptionItem.costCrc,
      })
      .from(redemptionItem)
      .where(eq(redemptionItem.redemptionId, id));
    expect(items).toEqual([{ name: "Taza 80", points: 80, cost: 4_000 }]);
  });

  it("never take the balance below zero, even at once (SC-007)", async () => {
    const code = await aCode(world);
    await aPurchase(world, code, 100_000);
    const results = await Promise.allSettled([redeem(code, 60), redeem(code, 60)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const failure = results.find((result) => result.status === "rejected") as PromiseRejectedResult;
    expect(`${failure.reason?.message ?? ""} ${failure.reason?.cause?.message ?? ""}`).toMatch(
      /points_balance_negative/,
    );
    expect(await balance(world, code.id)).toBe(40);
  });

  it("refuse totals that are not the items' sums, and another shop's souvenir", async () => {
    const code = await aCode(world);
    await aPurchase(world, code, 100_000);
    const validationId = await aValidation(world, code, {
      businessId: world.bizB,
      access: world.accessOther,
      offerId: null,
    });
    const mine = await aSouvenir(10);
    const theirs = await aSouvenir(10, world.bizA);
    const attempt = (souvenirId: string, points: number) =>
      asAccess(world, world.otherCashier, world.bizB, async (tx) => {
        const [row] = await tx
          .insert(redemption)
          .values({
            businessId: world.bizB,
            validationId,
            code: "XX-2222-2222",
            businessAccessId: world.accessOther,
            points,
            costCrc: points * 50,
          })
          .returning({ id: redemption.id });
        await tx
          .insert(redemptionItem)
          .values({ redemptionId: row!.id, souvenirId, name: "x", points: 1, costCrc: 1 });
      });
    await expectDbError(attempt(mine, 20), /redemption_totals_mismatch/);
    await expectDbError(attempt(theirs, 10), /souvenir_unavailable/);
  });
});

describe("purges (data model: purges keep the money rows)", () => {
  it("delete a property's codes while purchases, validations and redemptions stay", async () => {
    const code = await aCode(world);
    const bought = await aPurchase(world, code, 30_000);
    const redemptionId = await redeem(code, 10);
    const [row] = await handle.db
      .select({ stayId: benefitCode.stayId })
      .from(benefitCode)
      .where(eq(benefitCode.id, code.id));
    const [owner] = await handle.db
      .select({ propertyId: stay.propertyId })
      .from(stay)
      .where(eq(stay.id, row!.stayId));
    await handle.db.delete(property).where(eq(property.id, owner!.propertyId));
    const [kept] = await handle.db.select().from(purchase).where(eq(purchase.id, bought.id));
    expect(kept).toMatchObject({ benefitCodeId: null, code: code.code, totalCrc: 30_000 });
    const [validation] = await handle.db
      .select()
      .from(codeValidation)
      .where(eq(codeValidation.id, bought.validationId));
    expect(validation).toMatchObject({ benefitCodeId: null, code: code.code, result: "valid" });
    const [redeemed] = await handle.db
      .select()
      .from(redemption)
      .where(eq(redemption.id, redemptionId));
    expect(redeemed).toMatchObject({ benefitCodeId: null, code: code.code, points: 10 });
    const entries = await handle.db
      .select({ id: pointsEntry.id })
      .from(pointsEntry)
      .where(eq(pointsEntry.benefitCodeId, code.id));
    expect(entries).toEqual([]);
  });

  it("delete a workspace while its purchases stay", async () => {
    const ws = randomUUID();
    await handle.db.insert(workspace).values({ id: ws, name: "Se va", createdBy: world.host });
    const local = { ...world, ws };
    const code = await aCode(local);
    const bought = await aPurchase(local, code, 4_000);
    await handle.db.delete(workspace).where(eq(workspace.id, ws));
    const [kept] = await handle.db.select().from(purchase).where(eq(purchase.id, bought.id));
    expect(kept).toMatchObject({ workspaceId: null, benefitCodeId: null, totalCrc: 4_000 });
  });
});
