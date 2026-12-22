import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { addDays } from "@guidesk/domain";
import { uniqueEmail, type systemQuery } from "./helpers.js";
import { insertStay } from "./property-helpers.js";

type Db = ReturnType<typeof systemQuery>;

/** A house where the audit tests' codes come from (spec 033), and its zone's place. */
export interface AuditPlace {
  workspaceId: string;
  propertyId: string;
}

export interface CodeOnFile {
  codeId: string;
  code: string;
  workspaceId: string;
}

/** The Benefits code of a new two-night stay at the house, starting today. */
export async function aCode(db: Db, place: AuditPlace): Promise<CodeOnFile> {
  const today = new Date().toISOString().slice(0, 10);
  const stayId = await insertStay(db, place.workspaceId, place.propertyId, {
    checkInDate: today,
    checkoutDate: addDays(today, 2),
    channel: "Direct",
  });
  const { rows } = await db.query<{ id: string; code: string }>(
    `SELECT id, code FROM benefit_code WHERE stay_id = $1`,
    [stayId],
  );
  return { codeId: rows[0]!.id, code: rows[0]!.code, workspaceId: place.workspaceId };
}

export interface Till {
  businessId: string;
  accessId: string;
  offerId: string;
}

/** A cashier access and the business's current offer. */
export async function aTill(db: Db, businessId: string): Promise<Till> {
  const { rows } = await db.query<{ access: string; offer: string }>(
    `WITH a AS (
       INSERT INTO business_access (business_id, email, role)
       VALUES ($1, $2, 'cashier') RETURNING id)
     SELECT a.id AS access, o.id AS offer FROM a, business_offer o WHERE o.business_id = $1`,
    [businessId, uniqueEmail("caja-audit")],
  );
  return { businessId, accessId: rows[0]!.access, offerId: rows[0]!.offer };
}

export interface PurchaseSeed {
  deviceTime: Date;
  totalCrc?: number;
  latitude: number;
  longitude: number;
  accuracyM?: number;
  /** Seconds between the phone's time and the server's arrival; 0 inserts it as made. */
  arrivesAfterSeconds?: number;
  /** Spec 033b: the booking the validation was for, so the purchase ties it. */
  bookingId?: string;
  /** Spec 039 FR-030: registered without a receipt photo. */
  noPhoto?: boolean;
}

/**
 * A live purchase with `code` at the till's business, made as the register makes it (validation
 * one minute before, photo, purchase), so the purchase triggers run. With `arrivesAfterSeconds`,
 * the arrival is moved afterwards, as only the system role may.
 */
export async function aPurchase(
  db: Db,
  till: Till,
  code: CodeOnFile,
  seed: PurchaseSeed,
): Promise<string> {
  const { rows: validations } = await db.query<{ id: string }>(
    `INSERT INTO code_validation (business_id, business_access_id, result, code, benefit_code_id,
       workspace_id, offer_id, booking_id, created_at)
     VALUES ($1, $2, 'valid', $3, $4, $5, $6, $7, $8::timestamptz - interval '1 minute')
     RETURNING id`,
    [
      till.businessId,
      till.accessId,
      code.code,
      code.codeId,
      code.workspaceId,
      till.offerId,
      seed.bookingId ?? null,
      seed.deviceTime,
    ],
  );
  const { rows: photos } = seed.noPhoto
    ? { rows: [{ id: null }] }
    : await db.query<{ id: string }>(
        `INSERT INTO invoice_photo (id, business_id, validation_id, business_access_id, declared_type,
       declared_size, upload_key)
     VALUES (gen_random_uuid(), $1, $2, $3, 'image/jpeg', 1000, $4) RETURNING id`,
        [
          till.businessId,
          validations[0]!.id,
          till.accessId,
          `uploads/${till.businessId}/${randomUUID()}`,
        ],
      );
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO purchase (business_id, validation_id, send_id, total_crc, invoice_photo_id,
       latitude, longitude, accuracy_m, device_time, registered_by)
     VALUES ($1, $2, gen_random_uuid(), $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [
      till.businessId,
      validations[0]!.id,
      seed.totalCrc ?? 10_000,
      photos[0]!.id,
      seed.latitude,
      seed.longitude,
      seed.accuracyM ?? 10,
      seed.deviceTime,
      till.accessId,
    ],
  );
  const purchaseId = rows[0]!.id;
  await db.query(
    `UPDATE purchase SET received_at = device_time + make_interval(secs => $2) WHERE id = $1`,
    [purchaseId, seed.arrivesAfterSeconds ?? 0],
  );
  return purchaseId;
}

/** The warnings of one code, oldest first. */
export async function warningsOf(db: Db, codeId: string) {
  const { rows } = await db.query<{
    id: string;
    rule: string;
    business_id: string;
    purchase_id: string | null;
    detail: Record<string, unknown>;
    dedupe_key: string | null;
  }>(
    `SELECT id, rule, business_id, purchase_id, detail, dedupe_key FROM audit_warning
      WHERE benefit_code_id = $1 ORDER BY created_at, rule`,
    [codeId],
  );
  return rows;
}

/** `minutes` after `base`. */
export const after = (base: Date, minutes: number) => new Date(base.getTime() + minutes * 60_000);

/**
 * Spec 033b: a redemption of one souvenir of `points` at the till's business, made now as the
 * register makes it (a fresh validation, the redemption and its item in one transaction).
 */
export async function aRedemption(
  pool: Pool,
  till: Till,
  code: CodeOnFile,
  points: number,
  costCrc: number,
): Promise<string> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: validations } = await client.query<{ id: string }>(
      `INSERT INTO code_validation (business_id, business_access_id, result, code,
         benefit_code_id, workspace_id, offer_id)
       VALUES ($1, $2, 'valid', $3, $4, $5, $6) RETURNING id`,
      [till.businessId, till.accessId, code.code, code.codeId, code.workspaceId, till.offerId],
    );
    const { rows: souvenirs } = await client.query<{ id: string }>(
      `INSERT INTO souvenir (shop_id, name, points, cost_crc, active)
       VALUES ($1, 'Taza de cerámica', $2, $3, true) RETURNING id`,
      [till.businessId, points, costCrc],
    );
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO redemption (business_id, validation_id, business_access_id, points, cost_crc)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [till.businessId, validations[0]!.id, till.accessId, points, costCrc],
    );
    await client.query(`INSERT INTO redemption_item (redemption_id, souvenir_id) VALUES ($1, $2)`, [
      rows[0]!.id,
      souvenirs[0]!.id,
    ]);
    await client.query("COMMIT");
    return rows[0]!.id;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
