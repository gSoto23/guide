import { and, eq, inArray, sql } from "drizzle-orm";
import {
  business,
  businessAccess,
  businessOffer,
  souvenir,
  zone,
  type Database,
} from "@guidesk/db";
import type { BusinessCategory } from "@guidesk/domain";
import { DEMO_BUSINESSES, DEMO_RATES, DEMO_ZONE } from "./network-content.js";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Two demo runs at once wait on this lock, so the network is made once (research R11). */
const NETWORK_LOCK_KEY = 310_201;
const DAY_MS = 86_400_000;
/** The offers started long before the oldest demo purchase (four months back). */
const OFFER_AGE_DAYS = 200;

export interface DemoNetworkBusiness {
  id: string;
  name: string;
  category: BusinessCategory;
  /** Made by this run: its photos are still to add. */
  created: boolean;
  souvenirs: { id: string; name: string; points: number }[];
}

export interface DemoNetwork {
  zoneId: string;
  businesses: DemoNetworkBusiness[];
}

/**
 * The shared demo network (FR-006, FR-011): made on the first run, found on later ones. Every run
 * gives the account the demo is made for owner access to the six businesses (Q3); an access it
 * already has is left as it is.
 */
export async function ensureDemoNetwork(
  tx: Tx,
  input: { email: string; staffUserId: string; now: Date },
): Promise<DemoNetwork> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${NETWORK_LOCK_KEY})`);
  const startedAt = new Date(input.now.getTime() - OFFER_AGE_DAYS * DAY_MS);

  const [existingZone] = await tx
    .select({ id: zone.id })
    .from(zone)
    .where(and(eq(zone.slug, DEMO_ZONE.slug), eq(zone.demo, true)));
  const zoneId =
    existingZone?.id ??
    (
      await tx
        .insert(zone)
        .values({
          slug: DEMO_ZONE.slug,
          name: DEMO_ZONE.name,
          codePrefix: DEMO_ZONE.codePrefix,
          centerLatitude: DEMO_ZONE.center.latitude,
          centerLongitude: DEMO_ZONE.center.longitude,
          radiusKm: DEMO_ZONE.radiusKm,
          demo: true,
        })
        .returning({ id: zone.id })
    )[0]!.id;

  const found = await tx
    .select({ id: business.id, name: business.name })
    .from(business)
    .where(
      and(
        eq(business.demo, true),
        inArray(
          business.name,
          DEMO_BUSINESSES.map((item) => item.name),
        ),
      ),
    );
  const idByName = new Map(found.map((row) => [row.name, row.id]));

  const businesses: DemoNetworkBusiness[] = [];
  for (const content of DEMO_BUSINESSES) {
    const knownId = idByName.get(content.name);
    if (knownId) {
      const souvenirs = await tx
        .select({ id: souvenir.id, name: souvenir.name, points: souvenir.points })
        .from(souvenir)
        .where(and(eq(souvenir.shopId, knownId), eq(souvenir.active, true)))
        .orderBy(souvenir.points);
      businesses.push({
        id: knownId,
        name: content.name,
        category: content.category,
        created: false,
        souvenirs,
      });
      continue;
    }
    const [row] = await tx
      .insert(business)
      .values({
        name: content.name,
        category: content.category,
        contractSignedOn: startedAt.toISOString().slice(0, 10),
        addressLine1: content.addressLine1,
        latitude: content.pin.latitude,
        longitude: content.pin.longitude,
        country: "CR",
        hours: content.hours,
        bookingEnabled: content.bookings !== null,
        bookingAsksTime: content.bookings?.asksTime ?? true,
        bookingAsksParty: content.bookings?.asksParty ?? true,
        createdBy: input.staffUserId,
        demo: true,
      })
      .returning({ id: business.id });
    const id = row!.id;
    await tx.insert(businessOffer).values({
      businessId: id,
      ...DEMO_RATES,
      conditionEs: content.conditionEs,
      conditionEn: content.conditionEn,
      validFrom: startedAt,
      createdBy: input.staffUserId,
    });
    const souvenirs =
      content.souvenirs.length === 0
        ? []
        : await tx
            .insert(souvenir)
            .values(
              content.souvenirs.map((item) => ({
                shopId: id,
                name: item.name,
                points: item.points,
                costCrc: item.costCrc,
                createdBy: input.staffUserId,
              })),
            )
            .returning({ id: souvenir.id, name: souvenir.name, points: souvenir.points });
    businesses.push({
      id,
      name: content.name,
      category: content.category,
      created: true,
      souvenirs,
    });
  }

  await tx
    .insert(businessAccess)
    .values(
      businesses.map((item) => ({
        businessId: item.id,
        email: input.email,
        role: "owner" as const,
        status: "active" as const,
        activatedAt: input.now,
        createdBy: input.staffUserId,
      })),
    )
    .onConflictDoNothing({ target: [businessAccess.businessId, businessAccess.email] });

  return { zoneId, businesses };
}
