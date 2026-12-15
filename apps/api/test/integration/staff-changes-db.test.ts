import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { staffAccount } from "./admin-helpers.js";
import {
  aCode,
  aPurchase,
  aRedemption,
  after,
  aTill,
  type AuditPlace,
  type Till,
} from "./audit-helpers.js";
import { insertBusiness, insertZone } from "./benefits-helpers.js";
import { signIn, systemQuery } from "./helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 033b (T005; FR-001 to FR-010, FR-020, AC-SEC-001 to AC-SEC-003, AC-SEC-006; research R1 to
 * R4): staff change a purchase or reverse a redemption only by inserting a row as themselves; the
 * database applies it past the business's 30-minute window, moves the points, the host's earnings
 * and the booking, refuses a stale or useless change, and keeps both tables append-only. The
 * business's own window is unchanged (purchase_guard is not edited; provider-purchases.test.ts
 * keeps checking `correction_closed`). Fictional houses and businesses in Puerto Rico, where no
 * other test file puts any.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let pool: pg.Pool;
let staff: { userId: string };
let otherStaff: { userId: string };
let team: TeamWorkspace;
let place: AuditPlace;
let till: Till;

const SAN_JUAN = { latitude: 18.4655, longitude: -66.1057 };
const HOURS_AGO = (hours: number) => after(new Date(), -60 * hours);

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  pool = new pg.Pool({ connectionString: inject("databaseUrl"), max: 2 });
  staff = await staffAccount(ctx, db, { passkey: false });
  otherStaff = await staffAccount(ctx, db, { passkey: false });
  team = await seedTeam(ctx, db, "staff-changes-db");
  await insertZone(db, "san-juan-033b", "San Juan", "SJB", SAN_JUAN, 15);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa San Juan Prueba', ARRAY['es'], 'ready', 'manual', 'PR',
       'America/Puerto_Rico', $2, $3, $4)
     RETURNING id`,
    [team.workspaceId, SAN_JUAN.latitude, SAN_JUAN.longitude, team.owner.userId],
  );
  place = { workspaceId: team.workspaceId, propertyId: rows[0]!.id };
  till = await aTill(
    db,
    await insertBusiness(db, { name: "Mofongo Prueba", country: "PR", ...SAN_JUAN }),
  );
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
  await pool.end();
});

/**
 * Runs `statement` as the application role with `userId` signed in (and, for a business session,
 * its business and access); returns the rows changed.
 */
async function asApp(
  userId: string,
  statement: string,
  values: unknown[] = [],
  business?: { businessId: string; accessId: string },
): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE guidesk_app");
    await client.query(`SELECT set_config('app.user_id', $1, true)`, [userId]);
    if (business) {
      await client.query(
        `SELECT set_config('app.business_id', $1, true),
                set_config('app.business_access_id', $2, true)`,
        [business.businessId, business.accessId],
      );
    }
    const result = await client.query(statement, values);
    await client.query("COMMIT");
    return result.rowCount ?? 0;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

const CHANGE = `INSERT INTO purchase_staff_change
  (purchase_id, kind, total_before, total_after, reason, changed_by)
  VALUES ($1, $2, $3, $4, $5, $6)`;
const REVERSAL = `INSERT INTO redemption_reversal (redemption_id, reason, reversed_by)
  VALUES ($1, $2, $3)`;

/** A purchase of `totalCrc` made two hours ago, past the business's window, and its code. */
async function anOldPurchase(totalCrc = 10_000, bookingId?: string) {
  const code = await aCode(db, place);
  const purchaseId = await aPurchase(db, till, code, {
    deviceTime: HOURS_AGO(2),
    totalCrc,
    ...SAN_JUAN,
    bookingId,
  });
  return { purchaseId, code };
}

async function money(purchaseId: string) {
  const { rows } = await db.query<{
    total_crc: number;
    corrected_at: Date | null;
    cancelled_at: Date | null;
    host_commission_crc: number;
    points: number;
    earned: number;
  }>(
    `SELECT p.total_crc, p.corrected_at, p.cancelled_at, p.host_commission_crc,
       (SELECT coalesce(sum(e.points), 0)::int FROM points_entry e WHERE e.purchase_id = p.id)
         AS points,
       (SELECT coalesce(sum(h.amount_crc), 0)::int FROM host_earning h WHERE h.purchase_id = p.id)
         AS earned
     FROM purchase p WHERE p.id = $1`,
    [purchaseId],
  );
  return rows[0]!;
}

describe("staff changes in the database (spec 033b)", () => {
  it("lets only staff insert, and only as themselves", async () => {
    const { purchaseId, code } = await anOldPurchase();
    const redemptionId = await aRedemption(pool, till, code, 5, 2_500);
    const args = [purchaseId, "correction", 10_000, 9_000, "Factura dice ₡9 000"];
    await expect(asApp(team.owner.userId, CHANGE, [...args, team.owner.userId])).rejects.toThrow(
      /row-level security/,
    );
    await expect(asApp(staff.userId, CHANGE, [...args, otherStaff.userId])).rejects.toThrow(
      /row-level security/,
    );
    await expect(
      asApp(team.owner.userId, REVERSAL, [redemptionId, "Duplicado", team.owner.userId]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      asApp(staff.userId, REVERSAL, [redemptionId, "Duplicado", otherStaff.userId]),
    ).rejects.toThrow(/row-level security/);
    // Staff have no other way to change a purchase: a direct update reaches no row.
    expect(
      await asApp(staff.userId, `UPDATE purchase SET total_crc = 1 WHERE id = $1`, [purchaseId]),
    ).toBe(0);
    expect((await money(purchaseId)).total_crc).toBe(10_000);
  });

  it("corrects past the window and moves the points and the host's earnings", async () => {
    const { purchaseId } = await anOldPurchase(10_000);
    const before = await money(purchaseId);
    expect(before).toMatchObject({ points: 10, corrected_at: null });
    expect(before.earned).toBe(Number(before.host_commission_crc));
    expect(
      await asApp(staff.userId, CHANGE, [
        purchaseId,
        "correction",
        10_000,
        4_000,
        "La factura dice ₡4 000",
        staff.userId,
      ]),
    ).toBe(1);
    const corrected = await money(purchaseId);
    expect(corrected.total_crc).toBe(4_000);
    expect(corrected.corrected_at).not.toBeNull();
    expect(corrected.points).toBe(4);
    expect(corrected.earned).toBe(Number(corrected.host_commission_crc));
    expect(Number(corrected.host_commission_crc)).toBeLessThan(Number(before.host_commission_crc));
    const { rows } = await db.query<{ source: string }>(
      `SELECT source FROM host_earning WHERE purchase_id = $1 ORDER BY created_at`,
      [purchaseId],
    );
    expect(rows.map((row) => row.source)).toEqual(["purchase", "correction"]);
    const { rows: changes } = await db.query<{ changed_at: Date | null }>(
      `SELECT changed_at FROM purchase_staff_change WHERE purchase_id = $1`,
      [purchaseId],
    );
    expect(changes).toHaveLength(1);
    expect(changes[0]!.changed_at).not.toBeNull();
  });

  it("refuses a stale total, the same total and a cancelled purchase", async () => {
    const { purchaseId } = await anOldPurchase(10_000);
    const change = (kind: string, totalBefore: number, totalAfter: number | null) =>
      asApp(staff.userId, CHANGE, [
        purchaseId,
        kind,
        totalBefore,
        totalAfter,
        "Revisión",
        staff.userId,
      ]);
    await expect(change("correction", 9_999, 5_000)).rejects.toThrow(/total_changed/);
    await expect(change("correction", 10_000, 10_000)).rejects.toThrow(/same_total|check/);
    expect(await change("cancellation", 10_000, null)).toBe(1);
    await expect(change("correction", 10_000, 5_000)).rejects.toThrow(/purchase_cancelled/);
    await expect(change("cancellation", 10_000, null)).rejects.toThrow(/purchase_cancelled/);
    const { rows } = await db.query(`SELECT 1 FROM purchase_staff_change WHERE purchase_id = $1`, [
      purchaseId,
    ]);
    expect(rows).toHaveLength(1);
  });

  it("cancels: the points and the host's share go to zero and the booking is untied", async () => {
    const code = await aCode(db, place);
    const { rows: bookings } = await db.query<{ id: string }>(
      `INSERT INTO booking (business_id, code_id, local_date, local_time, party_size, language,
         answer_by, over_at)
       VALUES ($1, $2, current_date, '19:00', 2, 'es', now() + interval '2 hours',
         now() + interval '2 hours')
       RETURNING id`,
      [till.businessId, code.codeId],
    );
    const bookingId = bookings[0]!.id;
    // The Caja confirms it, as only a business access may.
    const { rows: access } = await db.query<{ email: string }>(
      `SELECT email FROM business_access WHERE id = $1`,
      [till.accessId],
    );
    await signIn(ctx, access[0]!.email);
    const { rows: caja } = await db.query<{ id: string }>(
      `SELECT id FROM "user" WHERE lower(email) = lower($1)`,
      [access[0]!.email],
    );
    expect(
      await asApp(
        caja[0]!.id,
        `UPDATE booking SET status = 'confirmed' WHERE id = $1`,
        [bookingId],
        {
          businessId: till.businessId,
          accessId: till.accessId,
        },
      ),
    ).toBe(1);
    const purchaseId = await aPurchase(db, till, code, {
      deviceTime: HOURS_AGO(2),
      totalCrc: 8_000,
      ...SAN_JUAN,
      bookingId,
    });
    const tied = await db.query<{ status: string; purchase_id: string | null }>(
      `SELECT status, purchase_id FROM booking WHERE id = $1`,
      [bookingId],
    );
    expect(tied.rows[0]).toEqual({ status: "came", purchase_id: purchaseId });
    expect(
      await asApp(staff.userId, CHANGE, [
        purchaseId,
        "cancellation",
        8_000,
        null,
        "Compra duplicada",
        staff.userId,
      ]),
    ).toBe(1);
    const cancelled = await money(purchaseId);
    expect(cancelled.cancelled_at).not.toBeNull();
    expect(cancelled.points).toBe(0);
    expect(cancelled.earned).toBe(0);
    const untied = await db.query<{ status: string; purchase_id: string | null }>(
      `SELECT status, purchase_id FROM booking WHERE id = $1`,
      [bookingId],
    );
    expect(untied.rows[0]).toEqual({ status: "confirmed", purchase_id: null });
  });

  it("reverses a redemption once and gives the points back in one entry", async () => {
    const { code } = await anOldPurchase(10_000);
    const redemptionId = await aRedemption(pool, till, code, 5, 2_500);
    const balance = async () => {
      const { rows } = await db.query<{ n: number }>(
        `SELECT coalesce(sum(points), 0)::int AS n FROM points_entry WHERE benefit_code_id = $1`,
        [code.codeId],
      );
      return rows[0]!.n;
    };
    expect(await balance()).toBe(5);
    expect(await asApp(staff.userId, REVERSAL, [redemptionId, "No se entregó", staff.userId])).toBe(
      1,
    );
    expect(await balance()).toBe(10);
    const { rows } = await db.query<{ points: number; source: string; purchase_id: string | null }>(
      `SELECT points, source, purchase_id FROM points_entry
        WHERE redemption_id = $1 ORDER BY created_at, points`,
      [redemptionId],
    );
    expect(rows).toEqual([
      { points: -5, source: "redemption", purchase_id: null },
      { points: 5, source: "reversal", purchase_id: null },
    ]);
    await expect(
      asApp(otherStaff.userId, REVERSAL, [redemptionId, "Otra vez", otherStaff.userId]),
    ).rejects.toThrow(/duplicate key|redemption_reversal_pkey/);
    expect(await balance()).toBe(10);
  });

  it("keeps both tables append-only for the application role", async () => {
    const { purchaseId, code } = await anOldPurchase(10_000);
    const redemptionId = await aRedemption(pool, till, code, 5, 2_500);
    await asApp(staff.userId, CHANGE, [
      purchaseId,
      "correction",
      10_000,
      7_000,
      "Monto mal digitado",
      staff.userId,
    ]);
    await asApp(staff.userId, REVERSAL, [redemptionId, "Error de caja", staff.userId]);
    for (const statement of [
      `UPDATE purchase_staff_change SET reason = 'x' WHERE purchase_id = $1`,
      `DELETE FROM purchase_staff_change WHERE purchase_id = $1`,
    ]) {
      await expect(asApp(staff.userId, statement, [purchaseId])).rejects.toThrow(
        /permission denied|immutable/,
      );
    }
    for (const statement of [
      `UPDATE redemption_reversal SET reason = 'x' WHERE redemption_id = $1`,
      `DELETE FROM redemption_reversal WHERE redemption_id = $1`,
    ]) {
      await expect(asApp(staff.userId, statement, [redemptionId])).rejects.toThrow(
        /permission denied|immutable/,
      );
    }
  });
});
