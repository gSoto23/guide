import { randomUUID } from "node:crypto";
import { addDays } from "@guidesk/domain";
import { and, eq, isNull, sql } from "drizzle-orm";
import { expect } from "vitest";
import {
  benefitCode,
  business,
  businessAccess,
  businessOffer,
  codeValidation,
  invoicePhoto,
  membership,
  pointsEntry,
  property,
  purchase,
  stay,
  user,
  withRlsContext,
  workspace,
  type DbHandle,
  type Transaction,
} from "../../src/index.js";

/**
 * Spec 029 fixtures for the database tests: a host with a house in La Fortuna's zone, two
 * businesses with offers, and their accesses. Fictional data; every run uses fresh IDs.
 */
export interface ProviderWorld {
  handle: DbHandle;
  staff: string;
  host: string;
  ws: string;
  owner: string;
  cashier: string;
  otherCashier: string;
  bizA: string;
  bizB: string;
  offerA: string;
  accessOwner: string;
  accessCashier: string;
  accessOther: string;
}

export async function expectDbError(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e as { message?: string; cause?: { message?: string } },
  );
  expect(error, "expected the query to fail").toBeDefined();
  expect(`${error?.message ?? ""} ${error?.cause?.message ?? ""}`).toMatch(pattern);
}

export const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date());

const PIN = { latitude: 10.4755, longitude: -84.6185 };

export async function providerWorld(handle: DbHandle): Promise<ProviderWorld> {
  const id = (prefix: string) => `${prefix}-${randomUUID()}`;
  const staff = id("staff");
  const host = id("host");
  const owner = id("owner");
  const cashier = id("cashier");
  const otherCashier = id("other");
  await handle.db.insert(user).values(
    [staff, host, owner, cashier, otherCashier].map((userId) => ({
      id: userId,
      name: userId,
      email: `${userId}@example.com`,
      emailVerified: true,
      isStaff: userId === staff,
    })),
  );
  const ws = randomUUID();
  await handle.db.insert(workspace).values({ id: ws, name: "Casas", createdBy: host });
  await handle.db.insert(membership).values({ workspaceId: ws, userId: host, role: "owner" });
  const [a, b] = await handle.db
    .insert(business)
    .values([
      { ...PIN, name: "Soda A", category: "food" as const, createdBy: staff },
      { ...PIN, name: "Tienda B", category: "souvenirs" as const, createdBy: staff },
    ])
    .returning({ id: business.id });
  const offers = await handle.db
    .insert(businessOffer)
    .values(
      [a!.id, b!.id].map((businessId) => ({
        businessId,
        guestDiscountBp: 1000,
        guideskCommissionBp: 300,
        hostCommissionBp: 200,
        conditionEs: "En toda la cuenta",
        validFrom: new Date(Date.now() - 24 * 60 * 60 * 1000),
      })),
    )
    .returning({ id: businessOffer.id, businessId: businessOffer.businessId });
  const accesses = await handle.db
    .insert(businessAccess)
    .values([
      { businessId: a!.id, email: `${owner}@example.com`, role: "owner" as const },
      { businessId: a!.id, email: `${cashier}@example.com`, role: "cashier" as const },
      { businessId: b!.id, email: `${otherCashier}@example.com`, role: "cashier" as const },
    ])
    .returning({ id: businessAccess.id });
  return {
    handle,
    staff,
    host,
    ws,
    owner,
    cashier,
    otherCashier,
    bizA: a!.id,
    bizB: b!.id,
    offerA: offers.find((offer) => offer.businessId === a!.id)!.id,
    accessOwner: accesses[0]!.id,
    accessCashier: accesses[1]!.id,
    accessOther: accesses[2]!.id,
  };
}

/** A request of `userId` on `businessId`'s provider routes. */
export function asAccess<T>(
  world: ProviderWorld,
  userId: string,
  businessId: string,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return withRlsContext(world.handle.db, { userId, businessId }, fn);
}

/** A house with a stay valid today; the database gives it a Benefits code. */
export async function aCode(world: ProviderWorld): Promise<{ id: string; code: string }> {
  const [house] = await world.handle.db
    .insert(property)
    .values({
      workspaceId: world.ws,
      name: `Casa ${randomUUID().slice(0, 6)}`,
      guideLanguages: ["es"],
      setupStatus: "ready",
      source: "manual",
      createdBy: world.host,
      timeZone: "America/Costa_Rica",
      country: "CR",
      ...PIN,
    })
    .returning({ id: property.id });
  const [row] = await world.handle.db
    .insert(stay)
    .values({
      workspaceId: world.ws,
      propertyId: house!.id,
      source: "manual",
      checkInDate: addDays(today(), -1),
      checkoutDate: addDays(today(), 3),
      channel: "Directo",
    })
    .returning({ id: stay.id });
  const [code] = await world.handle.db
    .select({ id: benefitCode.id, code: benefitCode.code })
    .from(benefitCode)
    .where(and(eq(benefitCode.stayId, row!.id), isNull(benefitCode.revokedAt)));
  return code!;
}

/** A valid validation by `access` of business A (the owner role inserts it, as a fixture). */
export async function aValidation(
  world: ProviderWorld,
  code: { id: string; code: string },
  options: { access?: string; businessId?: string; offerId?: string | null; at?: Date } = {},
): Promise<string> {
  const [row] = await world.handle.db
    .insert(codeValidation)
    .values({
      businessId: options.businessId ?? world.bizA,
      businessAccessId: options.access ?? world.accessCashier,
      benefitCodeId: code.id,
      workspaceId: world.ws,
      code: code.code,
      result: "valid",
      offerId: options.offerId === undefined ? world.offerA : options.offerId,
      ...(options.at ? { createdAt: options.at } : {}),
    })
    .returning({ id: codeValidation.id });
  return row!.id;
}

export async function aPhoto(
  world: ProviderWorld,
  validationId: string,
  businessId = world.bizA,
  access = world.accessCashier,
): Promise<string> {
  const photoId = randomUUID();
  await world.handle.db.insert(invoicePhoto).values({
    id: photoId,
    businessId,
    validationId,
    businessAccessId: access,
    declaredType: "image/jpeg",
    declaredSize: 200_000,
    uploadKey: `uploads/${businessId}/${photoId}`,
  });
  return photoId;
}

/** A purchase row as the API sends it; the trigger fills the code, workspace and offer. */
export function purchaseValues(
  world: ProviderWorld,
  validationId: string,
  photoId: string,
  totalCrc: number,
  options: { access?: string; businessId?: string; deviceTime?: Date } = {},
) {
  return {
    businessId: options.businessId ?? world.bizA,
    validationId,
    sendId: randomUUID(),
    // Placeholders the BEFORE trigger replaces from the validation and its offer.
    code: "XX-2222-2222",
    offerId: world.offerA,
    guestDiscountBp: 0,
    guideskCommissionBp: 0,
    hostCommissionBp: 0,
    totalCrc,
    invoicePhotoId: photoId,
    latitude: 10.4756,
    longitude: -84.6186,
    accuracyM: 25,
    deviceTime: options.deviceTime ?? new Date(),
    registeredBy: options.access ?? world.accessCashier,
  };
}

export async function balance(world: ProviderWorld, benefitCodeId: string): Promise<number> {
  const [row] = await world.handle.db
    .select({ total: sql<number>`coalesce(sum(${pointsEntry.points}), 0)::int` })
    .from(pointsEntry)
    .where(eq(pointsEntry.benefitCodeId, benefitCodeId));
  return row!.total;
}

/** A purchase registered by the owner role (no RLS), for tests about what follows it. */
export async function aPurchase(
  world: ProviderWorld,
  code: { id: string; code: string },
  totalCrc: number,
): Promise<{ id: string; validationId: string }> {
  const validationId = await aValidation(world, code);
  const photoId = await aPhoto(world, validationId);
  const [row] = await world.handle.db
    .insert(purchase)
    .values(purchaseValues(world, validationId, photoId, totalCrc))
    .returning({ id: purchase.id });
  return { id: row!.id, validationId };
}
