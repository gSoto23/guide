import { and, eq, or } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import {
  adminAction,
  business,
  businessAccess,
  businessOffer,
  souvenir,
  user,
  zone,
  type Database,
} from "@guidesk/db";
import { crPostalCode } from "@guidesk/domain/cr-divisions";
import { simulatorAddress } from "./addresses.js";
import {
  accessEmail,
  SEED_BUSINESSES,
  SEED_OWNED_BUSINESS,
  SEED_PAUSED_SOUVENIR,
  SEED_RATES,
  SEED_ZONES,
  type SeedBusiness,
  type SeedZone,
} from "./network-content.js";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
/** The offers started long before the oldest seeded purchase (four months back). */
const OFFER_AGE_DAYS = 200;
/**
 * The cashier the other businesses had (spec 039 research R6): removed, and a mailbox simulator
 * address, so nobody signs in with it and anything sent to it is taken as delivered.
 */
export const FORMER_CASHIER_EMAIL = simulatorAddress("excaja");

export interface SeedNetworkBusiness extends Pick<
  SeedBusiness,
  "name" | "category" | "near" | "pin" | "hours" | "bookings" | "statements" | "paidBy" | "status"
> {
  id: string;
  /** The access that registers the business's seeded purchases, validations and bookings. */
  accessId: string;
  /** The business email's business: only its owner can answer a booking (research R6). */
  owned: boolean;
  /** False for the business staff haven't given an offer yet: nothing is validated there. */
  offered: boolean;
  souvenirs: { id: string; name: string; points: number }[];
}

export interface SeedNetwork {
  businesses: SeedNetworkBusiness[];
}

function facts(content: SeedBusiness) {
  const { name, category, near, pin, hours, bookings, statements, paidBy, status } = content;
  return { name, category, near, pin, hours, bookings, statements, paidBy, status };
}

/**
 * The zone with the seed's slug, or with its prefix, as staff may have made it; made here when
 * missing (a reset empties the zones, La Fortuna's included).
 */
async function ensureZone(tx: Tx, content: SeedZone): Promise<string> {
  const [found] = await tx
    .select({ id: zone.id })
    .from(zone)
    .where(or(eq(zone.slug, content.slug), eq(zone.codePrefix, content.codePrefix)))
    .limit(1);
  if (found) return found.id;
  const [created] = await tx
    .insert(zone)
    .values({
      slug: content.slug,
      name: content.name,
      codePrefix: content.codePrefix,
      centerLatitude: content.center.latitude,
      centerLongitude: content.center.longitude,
      radiusKm: content.radiusKm,
    })
    .returning({ id: zone.id });
  return created!.id;
}

/**
 * The seed's network (spec 031b FR-006, spec 039 FR-015, FR-016, FR-019, review findings 23 and
 * 24): Santa Teresa's and La Fortuna's zones, and seven businesses that staff made, each with its
 * address, offer (one has none yet) and souvenirs, and every one with WhatsApp bookings off. The
 * business email is the active owner of `SEED_OWNED_BUSINESS`. Each other business has a Dueño at
 * a simulator address, who accepted the invitation days after the business was made (an account
 * and an active access), except `SEED_UNCLAIMED_BUSINESS`, whose Dueño is still pending; Marisquería
 * Brisa also has a pending Caja. Each has the former cashier's removed access, which its history
 * names.
 */
export async function seedNetwork(
  tx: Tx,
  input: { businessEmail: string; staffUserId: string; now: Date },
): Promise<SeedNetwork> {
  const startedAt = new Date(input.now.getTime() - OFFER_AGE_DAYS * DAY_MS);
  for (const content of Object.values(SEED_ZONES)) await ensureZone(tx, content);

  const businesses: SeedNetworkBusiness[] = [];
  for (const [index, content] of SEED_BUSINESSES.entries()) {
    // The pin places it in its town's zone (spec 028).
    const [row] = await tx
      .insert(business)
      .values({
        name: content.name,
        category: content.category,
        contractSignedOn: startedAt.toISOString().slice(0, 10),
        // As staff's form saves an address: the distrito, the signs, and the distrito's code as the
        // postal code.
        districtCode: content.districtCode,
        addressLine1: content.addressLine1,
        postalCode: crPostalCode(content.districtCode) ?? null,
        latitude: content.pin.latitude,
        longitude: content.pin.longitude,
        country: "CR",
        hours: content.hours,
        bookingEnabled: false,
        bookingAsksTime: content.bookings?.asksTime ?? true,
        bookingAsksParty: content.bookings?.asksParty ?? true,
        createdBy: input.staffUserId,
      })
      .returning({ id: business.id });
    const id = row!.id;
    if (content.offer) {
      await tx.insert(businessOffer).values({
        businessId: id,
        ...SEED_RATES,
        conditionEs: content.offer.conditionEs,
        conditionEn: content.offer.conditionEn,
        validFrom: startedAt,
        createdBy: input.staffUserId,
      });
    }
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
    const owner = content.name === SEED_OWNED_BUSINESS;
    const [access] = await tx
      .insert(businessAccess)
      .values({
        businessId: id,
        email: owner ? input.businessEmail : FORMER_CASHIER_EMAIL,
        role: owner ? "owner" : "cashier",
        status: owner ? "active" : "removed",
        activatedAt: owner ? input.now : startedAt,
        removedAt: owner ? null : input.now,
        createdBy: input.staffUserId,
      })
      .returning({ id: businessAccess.id });
    // Accepted invitations: the account the emailed code made, then the first panel visit,
    // which activated the access, and «Empezar a validar». Days after staff added them.
    const acceptedAt = new Date(startedAt.getTime() + (index + 1) * DAY_MS);
    for (const item of content.accesses) {
      const email = accessEmail(item);
      if (item.person) {
        await tx.insert(user).values({
          id: randomBytes(24).toString("base64url"),
          name: item.person,
          email,
          emailVerified: true,
          createdAt: acceptedAt,
          updatedAt: acceptedAt,
        });
      }
      const activatedAt = item.person ? new Date(acceptedAt.getTime() + MINUTE_MS) : null;
      await tx.insert(businessAccess).values({
        businessId: id,
        email,
        role: item.role,
        status: item.person ? "active" : "pending",
        activatedAt,
        lastSeenAt: item.person ? new Date(input.now.getTime() - (index + 1) * DAY_MS) : null,
        welcomedAt: activatedAt && new Date(activatedAt.getTime() + 2 * MINUTE_MS),
        createdBy: input.staffUserId,
        ...(item.person ? { createdAt: startedAt } : {}),
      });
    }
    businesses.push({
      ...facts(content),
      id,
      accessId: access!.id,
      owned: owner,
      offered: content.offer !== null,
      souvenirs,
    });
  }
  return { businesses };
}

/**
 * After the history (admin drawings 02 and 04): staff warn one business and take one out of the
 * network, with their reasons in the admin log, and pause one souvenir that guests redeemed.
 */
export async function settleNetwork(
  tx: Tx,
  input: { network: SeedNetwork; staffUserId: string; now: Date },
): Promise<void> {
  const { network, staffUserId, now } = input;
  for (const item of network.businesses) {
    if (!item.status) continue;
    const { to, reason } = item.status;
    await tx
      .update(business)
      .set({ status: to, statusReason: reason, statusChangedAt: now, revision: 1 })
      .where(eq(business.id, item.id));
    await tx.insert(adminAction).values({
      staffUserId,
      action: "business.status_changed",
      targetKind: "business",
      targetId: item.id,
      businessId: item.id,
      before: { status: "active", reason: null },
      after: { status: to, reason },
      createdAt: now,
    });
  }
  const pausedId = network.businesses
    .flatMap((item) => item.souvenirs)
    .find((gift) => gift.name === SEED_PAUSED_SOUVENIR)?.id;
  if (!pausedId) return;
  const [paused] = await tx
    .update(souvenir)
    .set({ active: false, revision: 1, updatedAt: now })
    .where(and(eq(souvenir.id, pausedId), eq(souvenir.active, true)))
    .returning();
  if (!paused) return;
  // The same snapshot as staff's own edit (`SouvenirsService.update`).
  const snapshot = (active: boolean) => ({
    shopId: paused.shopId,
    name: paused.name,
    points: paused.points,
    costCrc: paused.costCrc,
    active,
    imageId: paused.imageId,
  });
  await tx.insert(adminAction).values({
    staffUserId,
    action: "souvenir.updated",
    targetKind: "souvenir",
    targetId: paused.id,
    businessId: paused.shopId,
    before: snapshot(true),
    after: snapshot(false),
    createdAt: now,
  });
}
