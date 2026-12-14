import { randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  benefitCode,
  booking,
  business,
  businessAccess,
  businessOffer,
  businessStatement,
  codeValidation,
  createDb,
  hostEarning,
  membership,
  property,
  purchase,
  stay,
  workspace,
  zone,
  type DbHandle,
} from "../../src/index.js";
import {
  aCode,
  aPhoto,
  aValidation,
  expectDbError,
  providerWorld,
  purchaseValues,
  type ProviderWorld,
} from "./provider-fixtures.js";

/**
 * Spec 031b (T006, data-model.md): the demo mark is copied from each row's parent at insert, never
 * changes after, and keeps demo and real codes, businesses and zones apart. Fictional data.
 */
let handle: DbHandle;
let world: ProviderWorld;
let demoWs: string;
let demoBiz: string;
let demoOffer: string;
let demoZone: string;
let demoAccess: string;

const PIN = { latitude: 10.4755, longitude: -84.6185 };
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date());
const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const letter = () => String.fromCharCode(65 + Math.floor(Math.random() * 26));

/** A house in `workspaceId` at the shared pin, with a stay valid today; returns its code. */
async function aHouseCode(workspaceId: string) {
  const [house] = await handle.db
    .insert(property)
    .values({
      workspaceId,
      name: `Casa ${randomUUID().slice(0, 6)}`,
      guideLanguages: ["es"],
      setupStatus: "ready",
      source: "manual",
      createdBy: world.host,
      timeZone: "America/Costa_Rica",
      country: "CR",
      ...PIN,
    })
    .returning({ id: property.id, zoneId: property.zoneId });
  const [row] = await handle.db
    .insert(stay)
    .values({
      workspaceId,
      propertyId: house!.id,
      source: "manual",
      checkInDate: addDays(today(), -1),
      checkoutDate: addDays(today(), 3),
      channel: "Directo",
    })
    .returning({ id: stay.id });
  const [code] = await handle.db
    .select({ id: benefitCode.id, code: benefitCode.code, demo: benefitCode.demo })
    .from(benefitCode)
    .where(and(eq(benefitCode.stayId, row!.id), isNull(benefitCode.revokedAt)));
  return { house: house!, code: code! };
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  world = await providerWorld(handle);
  demoWs = randomUUID();
  await handle.db
    .insert(workspace)
    .values({ id: demoWs, name: "Demo · Guidesk", createdBy: world.host, demo: true });
  await handle.db
    .insert(membership)
    .values({ workspaceId: demoWs, userId: world.host, role: "owner" });
  const [z] = await handle.db
    .insert(zone)
    .values({
      slug: `demo-${randomUUID().slice(0, 8)}`,
      name: "Zona Demo",
      codePrefix: `Q${letter()}${letter()}`,
      centerLatitude: PIN.latitude,
      centerLongitude: PIN.longitude,
      radiusKm: 5,
      demo: true,
    })
    .returning({ id: zone.id });
  demoZone = z!.id;
  const [b] = await handle.db
    .insert(business)
    .values({ ...PIN, name: "Soda Demo", category: "food", createdBy: world.staff, demo: true })
    .returning({ id: business.id, zoneId: business.zoneId });
  demoBiz = b!.id;
  const [offer] = await handle.db
    .insert(businessOffer)
    .values({
      businessId: demoBiz,
      guestDiscountBp: 1000,
      guideskCommissionBp: 300,
      hostCommissionBp: 200,
      conditionEs: "En toda la cuenta",
      validFrom: new Date(Date.now() - 86_400_000),
    })
    .returning({ id: businessOffer.id });
  demoOffer = offer!.id;
  const [access] = await handle.db
    .insert(businessAccess)
    .values({ businessId: demoBiz, email: `${world.owner}@example.com`, role: "owner" })
    .returning({ id: businessAccess.id });
  demoAccess = access!.id;
});

afterAll(async () => {
  await handle.pool.end();
});

describe("zones by kind", () => {
  it("puts a demo business in the demo zone and a real one in the real zone at the same pin", async () => {
    const [demo] = await handle.db
      .select({ zoneId: business.zoneId })
      .from(business)
      .where(eq(business.id, demoBiz));
    const [real] = await handle.db
      .select({ zoneId: business.zoneId })
      .from(business)
      .where(eq(business.id, world.bizA));
    expect(demo!.zoneId).toBe(demoZone);
    expect(real!.zoneId).not.toBe(demoZone);
  });

  it("gives a demo house the demo zone and a demo code, and a real house neither", async () => {
    const demo = await aHouseCode(demoWs);
    const real = await aHouseCode(world.ws);
    expect(demo.house.zoneId).toBe(demoZone);
    expect(demo.code.demo).toBe(true);
    expect(real.house.zoneId).not.toBe(demoZone);
    expect(real.code.demo).toBe(false);
  });
});

describe("marks copied at insert", () => {
  it("marks a validation, purchase and earning at a demo business", async () => {
    const { code } = await aHouseCode(demoWs);
    const [validation] = await handle.db
      .insert(codeValidation)
      .values({
        businessId: demoBiz,
        businessAccessId: demoAccess,
        benefitCodeId: code.id,
        workspaceId: demoWs,
        code: code.code,
        result: "valid",
        offerId: demoOffer,
      })
      .returning({ id: codeValidation.id, demo: codeValidation.demo });
    expect(validation!.demo).toBe(true);
    const photoId = await aPhoto(world, validation!.id, demoBiz, demoAccess);
    const [row] = await handle.db
      .insert(purchase)
      .values(
        purchaseValues(world, validation!.id, photoId, 20_000, {
          businessId: demoBiz,
          access: demoAccess,
        }),
      )
      .returning({ id: purchase.id, demo: purchase.demo });
    expect(row!.demo).toBe(true);
    const earnings = await handle.db
      .select({ demo: hostEarning.demo })
      .from(hostEarning)
      .where(eq(hostEarning.purchaseId, row!.id));
    expect(earnings.length).toBeGreaterThan(0);
    expect(earnings.every((earning) => earning.demo)).toBe(true);
  });

  it("marks a statement and a booking of a demo business, and not of a real one", async () => {
    const statements = await handle.db
      .insert(businessStatement)
      .values(
        [demoBiz, world.bizA].map((businessId) => ({
          businessId,
          month: "2026-01",
          purchasesCount: 1,
          salesCrc: 20_000,
          commissionCrc: 1_000,
          creditsCrc: 0,
          totalCrc: 1_000,
          invoiceReference: `SIM-202601-${randomUUID().slice(0, 6)}`,
          status: "sent" as const,
          dueOn: "2026-02-10",
          // A caller can't set the mark: the trigger copies the business's.
          demo: businessId === world.bizA,
        })),
      )
      .returning({ businessId: businessStatement.businessId, demo: businessStatement.demo });
    expect(statements.find((s) => s.businessId === demoBiz)!.demo).toBe(true);
    expect(statements.find((s) => s.businessId === world.bizA)!.demo).toBe(false);
    const { code } = await aHouseCode(demoWs);
    const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000);
    const [made] = await handle.db
      .insert(booking)
      .values({
        businessId: demoBiz,
        codeId: code.id,
        localDate: addDays(today(), 1),
        localTime: "19:00",
        partySize: 2,
        language: "es",
        answerBy: inHours(2),
        overAt: inHours(30),
      })
      .returning({ demo: booking.demo });
    expect(made!.demo).toBe(true);
  });

  it("refuses to change a mark after insert", async () => {
    await expectDbError(
      handle.db.update(business).set({ demo: false }).where(eq(business.id, demoBiz)),
      /demo_mark_fixed/,
    );
    await expectDbError(
      handle.db.update(business).set({ demo: true }).where(eq(business.id, world.bizA)),
      /demo_mark_fixed/,
    );
  });
});

describe("codes only validate at a business of their kind", () => {
  it("refuses a valid validation of a demo code at a real business", async () => {
    const { code } = await aHouseCode(demoWs);
    await expectDbError(
      handle.db.insert(codeValidation).values({
        businessId: world.bizA,
        businessAccessId: world.accessCashier,
        benefitCodeId: code.id,
        workspaceId: demoWs,
        code: code.code,
        result: "valid",
        offerId: world.offerA,
      }),
      /demo_kind_mismatch/,
    );
  });

  it("refuses a valid validation of a real code at a demo business", async () => {
    const code = await aCode(world);
    await expectDbError(
      aValidation(world, code, { businessId: demoBiz, offerId: demoOffer, access: demoAccess }),
      /demo_kind_mismatch/,
    );
  });
});

describe("booking numbers", () => {
  it("lets a demo business enable bookings with no number, and never hold one", async () => {
    await handle.db.execute(sql`UPDATE business SET booking_enabled = true WHERE id = ${demoBiz}`);
    await expectDbError(
      handle.db.execute(
        sql`UPDATE business SET booking_whatsapp = '50688880000' WHERE id = ${demoBiz}`,
      ),
      /business_demo_no_whatsapp/,
    );
    await expectDbError(
      handle.db.execute(sql`UPDATE business SET booking_enabled = true WHERE id = ${world.bizB}`),
      /business_booking_enabled/,
    );
  });
});
