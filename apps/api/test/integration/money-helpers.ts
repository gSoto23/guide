import { randomUUID } from "node:crypto";
import { addDays } from "@guidesk/domain";
import type { systemQuery } from "./helpers.js";
import { uniqueEmail } from "./helpers.js";
import { insertStay } from "./property-helpers.js";

type Db = ReturnType<typeof systemQuery>;

/** A house in a zone, where the money tests make their purchases (spec 031). */
export interface PurchasePlace {
  workspaceId: string;
  propertyId: string;
  timeZone: string;
  latitude: number;
  longitude: number;
}

/**
 * A live purchase at `businessId` with a code of a new stay at the place's house, made as the
 * cashier's register would (validation, photo, purchase): the host is credited 3 % of the total by
 * the trigger. `madeAt` backdates the purchase and its earning, as the system role may.
 */
export async function insertPurchase(
  db: Db,
  place: PurchasePlace,
  businessId: string,
  options: { totalCrc?: number; madeAt?: Date } = {},
): Promise<string> {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: place.timeZone }).format(new Date());
  const stayId = await insertStay(db, place.workspaceId, place.propertyId, {
    checkInDate: today,
    checkoutDate: addDays(today, 2),
    channel: "Direct",
  });
  const { rows: codes } = await db.query<{ id: string; code: string }>(
    `SELECT id, code FROM benefit_code WHERE stay_id = $1`,
    [stayId],
  );
  const code = codes[0]!;
  const { rows } = await db.query<{ access: string; offer: string }>(
    `WITH a AS (
       INSERT INTO business_access (business_id, email, role)
       VALUES ($1, $2, 'cashier') RETURNING id)
     SELECT a.id AS access, o.id AS offer FROM a, business_offer o WHERE o.business_id = $1`,
    [businessId, uniqueEmail("caja-dinero")],
  );
  const { access, offer } = rows[0]!;
  const { rows: validations } = await db.query<{ id: string }>(
    `INSERT INTO code_validation (business_id, business_access_id, result, code, benefit_code_id,
       workspace_id, offer_id)
     VALUES ($1, $2, 'valid', $3, $4, $5, $6) RETURNING id`,
    [businessId, access, code.code, code.id, place.workspaceId, offer],
  );
  const { rows: photos } = await db.query<{ id: string }>(
    `INSERT INTO invoice_photo (id, business_id, validation_id, business_access_id, declared_type,
       declared_size, upload_key)
     VALUES (gen_random_uuid(), $1, $2, $3, 'image/jpeg', 1000, $4) RETURNING id`,
    [businessId, validations[0]!.id, access, `uploads/${businessId}/${randomUUID()}`],
  );
  const { rows: purchases } = await db.query<{ id: string }>(
    `INSERT INTO purchase (business_id, validation_id, send_id, total_crc, invoice_photo_id,
       latitude, longitude, accuracy_m, device_time, registered_by)
     VALUES ($1, $2, gen_random_uuid(), $3, $4, $5, $6, 10, now(), $7) RETURNING id`,
    [
      businessId,
      validations[0]!.id,
      options.totalCrc ?? 20_000,
      photos[0]!.id,
      place.latitude,
      place.longitude,
      access,
    ],
  );
  const purchaseId = purchases[0]!.id;
  if (options.madeAt) {
    await db.query(`UPDATE purchase SET device_time = $2, received_at = $2 WHERE id = $1`, [
      purchaseId,
      options.madeAt,
    ]);
    await db.query(`UPDATE host_earning SET earned_at = $2 WHERE purchase_id = $1`, [
      purchaseId,
      options.madeAt,
    ]);
  }
  return purchaseId;
}
