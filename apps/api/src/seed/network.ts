import {
  business,
  businessAccess,
  businessOffer,
  souvenir,
  zone,
  type Database,
} from "@guidesk/db";
import {
  SEED_BUSINESSES,
  SEED_OWNED_BUSINESS,
  SEED_RATES,
  SEED_ZONE,
  type SeedBusiness,
} from "./network-content.js";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const DAY_MS = 86_400_000;
/** The offers started long before the oldest seeded purchase (four months back). */
const OFFER_AGE_DAYS = 200;
/**
 * The cashier the other businesses had (spec 039 research R6): an address under a reserved domain
 * (RFC 2606), and removed, so no message can leave for it and nobody signs in with it.
 */
export const FORMER_CASHIER_EMAIL = "caja-anterior@seed.invalid";

export interface SeedNetworkBusiness extends Pick<
  SeedBusiness,
  "name" | "category" | "near" | "pin" | "hours" | "bookings"
> {
  id: string;
  /** The access that registers the business's seeded purchases, validations and bookings. */
  accessId: string;
  /** The business email's business: only its owner can answer a booking (research R6). */
  owned: boolean;
  souvenirs: { id: string; name: string; points: number }[];
}

export interface SeedNetwork {
  zoneId: string;
  businesses: SeedNetworkBusiness[];
}

function facts(content: SeedBusiness) {
  const { name, category, near, pin, hours, bookings } = content;
  return { name, category, near, pin, hours, bookings };
}

/**
 * The seed's network (spec 031b FR-006, spec 039 FR-015, FR-016, FR-019): one zone and six
 * businesses that staff made, each with its offer and souvenirs, and every one with WhatsApp
 * bookings off. The business email is the active owner of `SEED_OWNED_BUSINESS`; each other
 * business has only the former cashier's removed access, which its history names.
 */
export async function seedNetwork(
  tx: Tx,
  input: { businessEmail: string; staffUserId: string; now: Date },
): Promise<SeedNetwork> {
  const startedAt = new Date(input.now.getTime() - OFFER_AGE_DAYS * DAY_MS);
  const [created] = await tx
    .insert(zone)
    .values({
      slug: SEED_ZONE.slug,
      name: SEED_ZONE.name,
      codePrefix: SEED_ZONE.codePrefix,
      centerLatitude: SEED_ZONE.center.latitude,
      centerLongitude: SEED_ZONE.center.longitude,
      radiusKm: SEED_ZONE.radiusKm,
    })
    .returning({ id: zone.id });

  const businesses: SeedNetworkBusiness[] = [];
  for (const content of SEED_BUSINESSES) {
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
        bookingEnabled: false,
        bookingAsksTime: content.bookings?.asksTime ?? true,
        bookingAsksParty: content.bookings?.asksParty ?? true,
        createdBy: input.staffUserId,
      })
      .returning({ id: business.id });
    const id = row!.id;
    await tx.insert(businessOffer).values({
      businessId: id,
      ...SEED_RATES,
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
    businesses.push({ ...facts(content), id, accessId: access!.id, owned: owner, souvenirs });
  }
  return { zoneId: created!.id, businesses };
}
