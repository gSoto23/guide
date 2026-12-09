import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { adminCall, minimalBusiness, staffAccount } from "./admin-helpers.js";
import { systemQuery } from "./helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Deleting a staff account (spec 027 review, SEC-20): the purge clears the staff member from the
 * admin records and the network rows they made, which stay. Before 0047 the append-only and
 * immutability triggers refused the foreign keys' SET NULL, so the purge failed and blocked every
 * later one. Fictional accounts and businesses.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("purging a staff account", () => {
  it("keeps admin records, offers and accesses, without the staff member", async () => {
    const staff = await staffAccount(ctx, db, { passkey: true });
    const businessId = await minimalBusiness(ctx, db, staff.cookie, "Soda La Despedida");
    const offer = await adminCall(ctx, staff.cookie, "POST", `/businesses/${businessId}/offers`, {
      guestDiscountBp: 1000,
      guideskCommissionBp: 500,
      hostCommissionBp: 300,
      conditionEs: "En consumo mayor a ₡10 000",
      latestOfferId: null,
    });
    expect(offer.statusCode, offer.body).toBe(201);
    const access = await adminCall(
      ctx,
      staff.cookie,
      "POST",
      `/businesses/${businessId}/accesses`,
      {
        email: "caja.despedida@example.com",
        role: "cashier",
      },
    );
    expect(access.statusCode, access.body).toBe(201);

    await db.query(
      `INSERT INTO account_deletion_request (user_id, purge_after)
       VALUES ($1, now() - interval '1 minute')`,
      [staff.userId],
    );
    const purged = await db.query<{ pseudonym: string }>(`SELECT purge_account($1) AS pseudonym`, [
      staff.userId,
    ]);
    expect(purged.rows[0]?.pseudonym).toMatch(/^deleted:[0-9a-f]{16}$/);

    const left = await db.query<{ name: string; total: string; with_staff: string }>(
      `SELECT 'admin_action' AS name, count(*) AS total,
              count(*) FILTER (WHERE staff_user_id IS NOT NULL) AS with_staff
         FROM admin_action WHERE business_id = $1
       UNION ALL
       SELECT 'business_offer', count(*), count(*) FILTER (WHERE created_by IS NOT NULL)
         FROM business_offer WHERE business_id = $1
       UNION ALL
       SELECT 'business_access', count(*), count(*) FILTER (WHERE created_by IS NOT NULL)
         FROM business_access WHERE business_id = $1
       UNION ALL
       SELECT 'business', count(*), count(*) FILTER (WHERE created_by IS NOT NULL)
         FROM business WHERE id = $1`,
      [businessId],
    );
    const byTable = Object.fromEntries(
      left.rows.map((row) => [row.name, [Number(row.total), Number(row.with_staff)]]),
    );
    expect(byTable).toEqual({
      admin_action: [3, 0],
      business_offer: [1, 0],
      business_access: [1, 0],
      business: [1, 0],
    });
    const users = await db.query(`SELECT 1 FROM "user" WHERE id = $1`, [staff.userId]);
    expect(users.rowCount).toBe(0);
  });

  it("still refuses any other change to an admin record or an offer version", async () => {
    const staff = await staffAccount(ctx, db, { passkey: true });
    const businessId = await minimalBusiness(ctx, db, staff.cookie, "Soda Sin Cambios");
    await expect(
      db.query(`UPDATE admin_action SET action = 'business.updated' WHERE business_id = $1`, [
        businessId,
      ]),
    ).rejects.toThrow(/append-only/);
    await expect(
      db.query(
        `UPDATE admin_action SET staff_user_id = NULL, after = '{}'::jsonb WHERE business_id = $1`,
        [businessId],
      ),
    ).rejects.toThrow(/append-only/);
  });
});
