import { randomUUID } from "node:crypto";
import { NETWORK_SCOPE_ID } from "@guidesk/domain";
import type { systemQuery } from "./helpers.js";

type Db = ReturnType<typeof systemQuery>;

/** Open every day from 08:00 to 20:00. */
export const DAY_HOURS = Object.fromEntries(
  ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((day) => [
    day,
    [{ open: "08:00", close: "20:00" }],
  ]),
);

/**
 * A zone of its own for a test file (spec 028): files share one database, and La Fortuna also holds
 * the admin tests' businesses, so each file maps its own spare distritos.
 */
export async function insertZone(
  db: Db,
  slug: string,
  name: string,
  prefix: string,
  districts: string[],
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO zone (slug, name, code_prefix) VALUES ($1, $2, $3) RETURNING id`,
    [slug, name, prefix],
  );
  const zoneId = rows[0]!.id;
  for (const district of districts) {
    await db.query(`INSERT INTO zone_district (district_code, zone_id) VALUES ($1, $2)`, [
      district,
      zoneId,
    ]);
  }
  return zoneId;
}

export interface BusinessSeed {
  name: string;
  districtCode: string;
  category?: "food" | "tours" | "souvenirs";
  status?: "active" | "warned" | "out";
  latitude?: number | null;
  longitude?: number | null;
  hours?: object;
  /** Basis points; null inserts no offer. */
  discountBp?: number | null;
  /** When the offer starts, relative to now in days (negative: started). */
  offerStartsInDays?: number;
  conditionEs?: string;
  conditionEn?: string | null;
}

/** Inserts a business and, unless told otherwise, a current 10 % offer. */
export async function insertBusiness(db: Db, seed: BusinessSeed): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO business (name, category, district_code, latitude, longitude, hours, status,
       instagram_url)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8) RETURNING id`,
    [
      seed.name,
      seed.category ?? "food",
      seed.districtCode,
      seed.latitude ?? null,
      seed.longitude ?? null,
      JSON.stringify(seed.hours ?? DAY_HOURS),
      seed.status ?? "active",
      "https://instagram.com/prueba",
    ],
  );
  const businessId = rows[0]!.id;
  if (seed.discountBp !== null) {
    await db.query(
      `INSERT INTO business_offer (business_id, guest_discount_bp, guidesk_commission_bp,
         host_commission_bp, condition_es, condition_en, valid_from)
       VALUES ($1, $2, 500, 300, $3, $4, now() + make_interval(days => $5))`,
      [
        businessId,
        seed.discountBp ?? 1000,
        seed.conditionEs ?? "En consumo en el local",
        seed.conditionEn === undefined ? "Dine-in only" : seed.conditionEn,
        seed.offerStartsInDays ?? -1,
      ],
    );
  }
  return businessId;
}

/** A ready network photo of a business (or a souvenir's photo when `businessId` is null). */
export async function insertNetworkImage(
  db: Db,
  businessId: string | null,
  position: number | null,
): Promise<string> {
  const id = randomUUID();
  const prefix = `media/${NETWORK_SCOPE_ID}/${id}/`;
  const variant = (name: string, bytes: number) => ({
    key: `${prefix}${name}.webp`,
    bytes,
    contentType: "image/webp",
  });
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO network_image (id, business_id, position, status, upload_key, object_prefix,
       declared_type, declared_size, variants)
     VALUES ($1, $2, $3, 'ready', $4, $5, 'image/webp', 1000, $6::jsonb)
     RETURNING id`,
    [
      id,
      businessId,
      position,
      `uploads/${NETWORK_SCOPE_ID}/${id}`,
      prefix,
      JSON.stringify({ large: variant("large", 10), small: variant("small", 5) }),
    ],
  );
  return rows[0]!.id;
}

/** The stay's live Benefits code, or undefined. */
export async function liveCode(db: Db, stayId: string): Promise<string | undefined> {
  const { rows } = await db.query<{ code: string }>(
    `SELECT code FROM benefit_code WHERE stay_id = $1 AND revoked_at IS NULL`,
    [stayId],
  );
  return rows[0]?.code;
}
