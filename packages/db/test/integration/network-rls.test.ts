import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  aiHelpUsage,
  business,
  businessAccess,
  businessOffer,
  createDb,
  membership,
  networkImage,
  networkSetting,
  property,
  souvenir,
  user,
  withRlsContext,
  workspace,
  zone,
  type DbHandle,
  type Transaction,
} from "../../src/index.js";

/**
 * RLS on the spec 027 tables (T004, research R3): only staff reach the network tables; every
 * application session reads the network settings and only staff change them; AI-help usage
 * stays in its workspace. Fictional data.
 */
let handle: DbHandle;
const staff = `staff-${randomUUID()}`;
const host = `host-${randomUUID()}`;
const other = `other-${randomUUID()}`;
const wsA = randomUUID();
const wsB = randomUUID();
let propA = "";
let zoneId = "";

async function expectDbError(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e as { message?: string; cause?: { message?: string } },
  );
  expect(error, "expected the query to fail").toBeDefined();
  expect(`${error?.message ?? ""} ${error?.cause?.message ?? ""}`).toMatch(pattern);
}

/** A request with no signed-in user, as guidesk_app (the guest guide's context). */
function anonymous<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return handle.db.transaction(async (tx) => {
    await tx.execute(sql.raw("SET LOCAL ROLE guidesk_app"));
    return fn(tx);
  });
}

const aBusiness = () => ({
  latitude: 10.4755,
  longitude: -84.6185,
  name: "Soda La Fortuna",
  category: "food" as const,
  createdBy: staff,
});

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  await handle.db.insert(user).values([
    { id: staff, name: "Staff", email: `${staff}@example.com`, isStaff: true },
    { id: host, name: "Host", email: `${host}@example.com` },
    { id: other, name: "Other", email: `${other}@example.com` },
  ]);
  await handle.db.insert(workspace).values([
    { id: wsA, name: "A", createdBy: host },
    { id: wsB, name: "B", createdBy: other },
  ]);
  await handle.db.insert(membership).values([
    { workspaceId: wsA, userId: host, role: "owner" },
    { workspaceId: wsB, userId: other, role: "owner" },
  ]);
  const [prop] = await handle.db
    .insert(property)
    .values({
      workspaceId: wsA,
      name: "Casa",
      guideLanguages: ["es"],
      setupStatus: "ready",
      source: "manual",
      createdBy: host,
    })
    .returning({ id: property.id });
  propA = prop!.id;
  const [seeded] = await handle.db
    .select({ id: zone.id })
    .from(zone)
    .where(eq(zone.slug, "la-fortuna"));
  zoneId = seeded!.id;
});

afterAll(async () => {
  await handle.pool.end();
});

describe("spec 027 RLS (T004)", () => {
  it("seeds La Fortuna and the 30-a-month AI-help cap", async () => {
    const [setting] = await handle.db.select().from(networkSetting);
    expect(setting?.id).toBe(1);
    expect(setting?.aiHelpMonthlyCap).toBe(30);
    expect(zoneId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("lets staff write and read businesses, offers, accesses, images and souvenirs", async () => {
    await withRlsContext(handle.db, { userId: staff }, async (tx) => {
      const [created] = await tx
        .insert(business)
        .values(aBusiness())
        .returning({ id: business.id });
      const businessId = created!.id;
      await tx.insert(businessOffer).values({
        businessId,
        guestDiscountBp: 1000,
        guideskCommissionBp: 300,
        hostCommissionBp: 200,
        conditionEs: "En consumo mayor a ₡5 000",
        validFrom: new Date(),
        createdBy: staff,
      });
      await tx
        .insert(businessAccess)
        .values({ businessId, email: "duena@example.com", role: "owner" });
      const [image] = await tx
        .insert(networkImage)
        .values({
          businessId,
          position: 0,
          uploadKey: `network-uploads/${randomUUID()}`,
          objectPrefix: `network/${randomUUID()}/`,
          declaredType: "image/jpeg",
          declaredSize: 1000,
        })
        .returning({ id: networkImage.id });
      await tx.insert(souvenir).values({
        shopId: businessId,
        name: "Taza de barro",
        points: 120,
        costCrc: 3500,
        imageId: image!.id,
      });
      expect(await tx.select({ id: zone.id }).from(zone)).not.toEqual([]);
      expect(await tx.select({ id: business.id }).from(business)).not.toEqual([]);
      expect(await tx.select({ id: businessOffer.id }).from(businessOffer)).not.toEqual([]);
      expect(await tx.select({ id: businessAccess.id }).from(businessAccess)).not.toEqual([]);
      expect(await tx.select({ id: networkImage.id }).from(networkImage)).not.toEqual([]);
      expect(await tx.select({ id: souvenir.id }).from(souvenir)).not.toEqual([]);
    });
  });

  it("hides the network tables from hosts and from requests with no user", async () => {
    const [seed] = await handle.db
      .insert(business)
      .values(aBusiness())
      .returning({ id: business.id });
    const businessId = seed!.id;
    const [offer] = await handle.db
      .insert(businessOffer)
      .values({
        businessId,
        guestDiscountBp: 1000,
        guideskCommissionBp: 300,
        hostCommissionBp: 200,
        conditionEs: "En consumo mayor a ₡5 000",
        validFrom: new Date(Date.now() + 86_400_000),
      })
      .returning({ id: businessOffer.id });
    const [access] = await handle.db
      .insert(businessAccess)
      .values({ businessId, email: "caja@example.com", role: "cashier" })
      .returning({ id: businessAccess.id });
    const anImage = () => ({
      uploadKey: `network-uploads/${randomUUID()}`,
      objectPrefix: `network/${randomUUID()}/`,
      declaredType: "image/jpeg" as const,
      declaredSize: 1000,
    });
    const [image] = await handle.db
      .insert(networkImage)
      .values(anImage())
      .returning({ id: networkImage.id });
    const aSouvenir = () => ({ shopId: businessId, name: "Taza", points: 100, costCrc: 2000 });
    const [item] = await handle.db
      .insert(souvenir)
      .values(aSouvenir())
      .returning({ id: souvenir.id });
    const refused = /row-level security|permission denied/;

    for (const [run, member] of [
      [
        <T>(fn: (tx: Transaction) => Promise<T>) =>
          withRlsContext(handle.db, { userId: host, workspaceId: wsA }, fn),
        true,
      ],
      [anonymous, false],
    ] as const) {
      // Spec 028: workspace members read zones (a zone's name is not private).
      const zones = await run((tx) => tx.select({ slug: zone.slug }).from(zone));
      if (member) expect(zones.map((row) => row.slug)).toContain("la-fortuna");
      else expect(zones).toEqual([]);
      expect(await run((tx) => tx.select().from(business))).toEqual([]);
      expect(await run((tx) => tx.select().from(businessOffer))).toEqual([]);
      expect(await run((tx) => tx.select().from(businessAccess))).toEqual([]);
      expect(await run((tx) => tx.select().from(networkImage))).toEqual([]);
      expect(await run((tx) => tx.select().from(souvenir))).toEqual([]);

      // Inserts are refused outright (research R16, SEC-28).
      await expectDbError(
        run((tx) => tx.insert(business).values(aBusiness())),
        refused,
      );
      await expectDbError(
        run((tx) =>
          tx.insert(businessOffer).values({
            businessId,
            guestDiscountBp: 1000,
            guideskCommissionBp: 300,
            hostCommissionBp: 200,
            conditionEs: "Otra",
            validFrom: new Date(),
          }),
        ),
        refused,
      );
      await expectDbError(
        run((tx) =>
          tx.insert(businessAccess).values({ businessId, email: "x@example.com", role: "owner" }),
        ),
        refused,
      );
      await expectDbError(
        run((tx) => tx.insert(networkImage).values(anImage())),
        refused,
      );
      await expectDbError(
        run((tx) => tx.insert(souvenir).values(aSouvenir())),
        refused,
      );

      // Updates and deletes find nothing, or are not granted at all.
      const none = async (query: Promise<unknown[]>) => {
        const outcome = await query.then(
          (rows) => rows,
          (error: unknown) => error as { message?: string; cause?: { message?: string } },
        );
        if (Array.isArray(outcome)) expect(outcome).toEqual([]);
        else expect(`${outcome.message ?? ""} ${outcome.cause?.message ?? ""}`).toMatch(refused);
      };
      await none(
        run((tx) =>
          tx
            .update(business)
            .set({ name: "Otro" })
            .where(eq(business.id, businessId))
            .returning({ id: business.id }),
        ),
      );
      await none(
        run((tx) =>
          tx.delete(business).where(eq(business.id, businessId)).returning({ id: business.id }),
        ),
      );
      await none(
        run((tx) =>
          tx
            .delete(businessOffer)
            .where(eq(businessOffer.id, offer!.id))
            .returning({ id: businessOffer.id }),
        ),
      );
      await none(
        run((tx) =>
          tx
            .update(businessAccess)
            .set({ role: "owner" })
            .where(eq(businessAccess.id, access!.id))
            .returning({ id: businessAccess.id }),
        ),
      );
      await none(
        run((tx) =>
          tx
            .delete(businessAccess)
            .where(eq(businessAccess.id, access!.id))
            .returning({ id: businessAccess.id }),
        ),
      );
      await none(
        run((tx) =>
          tx
            .update(networkImage)
            .set({ status: "ready" })
            .where(eq(networkImage.id, image!.id))
            .returning({ id: networkImage.id }),
        ),
      );
      await none(
        run((tx) =>
          tx
            .delete(networkImage)
            .where(eq(networkImage.id, image!.id))
            .returning({ id: networkImage.id }),
        ),
      );
      await none(
        run((tx) =>
          tx
            .update(souvenir)
            .set({ points: 1 })
            .where(eq(souvenir.id, item!.id))
            .returning({ id: souvenir.id }),
        ),
      );
      await none(
        run((tx) =>
          tx.delete(souvenir).where(eq(souvenir.id, item!.id)).returning({ id: souvenir.id }),
        ),
      );
    }
    // Every seeded row is still there and unchanged.
    const [kept] = await handle.db
      .select({ name: business.name })
      .from(business)
      .where(eq(business.id, businessId));
    expect(kept?.name).toBe("Soda La Fortuna");
    expect(
      await handle.db.select().from(businessOffer).where(eq(businessOffer.id, offer!.id)),
    ).toHaveLength(1);
    expect(
      await handle.db.select().from(businessAccess).where(eq(businessAccess.id, access!.id)),
    ).toMatchObject([{ role: "cashier" }]);
    expect(
      await handle.db.select().from(networkImage).where(eq(networkImage.id, image!.id)),
    ).toMatchObject([{ status: "uploading" }]);
    expect(await handle.db.select().from(souvenir).where(eq(souvenir.id, item!.id))).toMatchObject([
      { points: 100 },
    ]);
  });

  it("lets every session read the settings and only staff change them", async () => {
    const asHost = await withRlsContext(handle.db, { userId: host, workspaceId: wsA }, (tx) =>
      tx.select({ cap: networkSetting.aiHelpMonthlyCap }).from(networkSetting),
    );
    expect(asHost).toEqual([{ cap: 30 }]);
    expect(
      await anonymous((tx) =>
        tx.select({ cap: networkSetting.aiHelpMonthlyCap }).from(networkSetting),
      ),
    ).toEqual([{ cap: 30 }]);
    const byHost = await withRlsContext(handle.db, { userId: host }, (tx) =>
      tx
        .update(networkSetting)
        .set({ aiHelpMonthlyCap: 999 })
        .where(eq(networkSetting.id, 1))
        .returning({ id: networkSetting.id }),
    );
    expect(byHost).toEqual([]);
    const byStaff = await withRlsContext(handle.db, { userId: staff }, (tx) =>
      tx
        .update(networkSetting)
        .set({ aiHelpMonthlyCap: 40, updatedBy: staff })
        .where(eq(networkSetting.id, 1))
        .returning({ cap: networkSetting.aiHelpMonthlyCap }),
    );
    expect(byStaff).toEqual([{ cap: 40 }]);
    await handle.db
      .update(networkSetting)
      .set({ aiHelpMonthlyCap: 30 })
      .where(eq(networkSetting.id, 1));
    await expectDbError(
      withRlsContext(handle.db, { userId: staff }, (tx) =>
        tx.insert(networkSetting).values({ id: 1, aiHelpMonthlyCap: 10 }),
      ),
      /permission denied/,
    );
  });

  it("keeps AI-help usage in its workspace", async () => {
    await withRlsContext(handle.db, { userId: host, workspaceId: wsA }, (tx) =>
      tx
        .insert(aiHelpUsage)
        .values({ workspaceId: wsA, propertyId: propA, month: "2026-12-01", used: 1 }),
    );
    expect(
      await withRlsContext(handle.db, { userId: other, workspaceId: wsB }, (tx) =>
        tx.select().from(aiHelpUsage),
      ),
    ).toEqual([]);
    expect(
      await withRlsContext(handle.db, { userId: other, workspaceId: wsA }, (tx) =>
        tx.select().from(aiHelpUsage),
      ),
    ).toEqual([]);
    await expectDbError(
      withRlsContext(handle.db, { userId: other, workspaceId: wsB }, (tx) =>
        tx.insert(aiHelpUsage).values({ workspaceId: wsA, propertyId: propA, month: "2027-01-01" }),
      ),
      /row-level security/,
    );
    const seen = await withRlsContext(handle.db, { userId: host, workspaceId: wsA }, (tx) =>
      tx.select({ used: aiHelpUsage.used }).from(aiHelpUsage),
    );
    expect(seen).toEqual([{ used: 1 }]);
  });
});
