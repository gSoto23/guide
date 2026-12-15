import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { staffAccount } from "./admin-helpers.js";
import { aCode, aPurchase, aTill, type AuditPlace, type Till } from "./audit-helpers.js";
import { insertBusiness, insertZone } from "./benefits-helpers.js";
import { systemQuery } from "./helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 033 (T009; FR-015, FR-022, FR-023, FR-026, FR-031, AC-SEC-001; research R4): the database
 * lets staff close a warning, a report or an invoice review in one direction only, refuses anyone
 * else, and keeps the other columns out of reach.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let pool: pg.Pool;
let staff: { userId: string };
let team: TeamWorkspace;
let place: AuditPlace;
let till: Till;

const VALPARAISO = { latitude: -33.0472, longitude: -71.6127 };

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  pool = new pg.Pool({ connectionString: inject("databaseUrl"), max: 1 });
  staff = await staffAccount(ctx, db, { passkey: false });
  team = await seedTeam(ctx, db, "audit-rls");
  await insertZone(db, "valparaiso-033r", "Valparaíso", "VPR", VALPARAISO, 15);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa Viña Prueba', ARRAY['es'], 'ready', 'manual', 'CL',
       'America/Santiago', $2, $3, $4)
     RETURNING id`,
    [team.workspaceId, VALPARAISO.latitude, VALPARAISO.longitude, team.owner.userId],
  );
  place = { workspaceId: team.workspaceId, propertyId: rows[0]!.id };
  till = await aTill(
    db,
    await insertBusiness(db, { name: "Café Viña", country: "CL", ...VALPARAISO }),
  );
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
  await pool.end();
});

/** Runs `statement` as the application role with `userId` signed in; returns the rows changed. */
async function asApp(userId: string, statement: string, values: unknown[] = []): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE guidesk_app");
    await client.query(`SELECT set_config('app.user_id', $1, true)`, [userId]);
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

async function aWarning(): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO audit_warning (rule, business_id) VALUES ('business_paused', $1) RETURNING id`,
    [till.businessId],
  );
  return rows[0]!.id;
}

async function aReport(): Promise<string> {
  const code = await aCode(db, place);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO missing_purchase_report (workspace_id, benefit_code_id, business_id, purchase_date,
       approx_amount_crc) VALUES ($1, $2, $3, '2026-03-10', 15000) RETURNING id`,
    [team.workspaceId, code.codeId, till.businessId],
  );
  return rows[0]!.id;
}

async function aLivePurchase(): Promise<string> {
  const code = await aCode(db, place);
  return aPurchase(db, till, code, { deviceTime: new Date("2026-03-11T15:00:00Z"), ...VALPARAISO });
}

const REVIEW_WARNING = `UPDATE audit_warning SET status = 'reviewed', reviewed_by = $2,
  reviewed_at = now(), note = 'Familia de 6' WHERE id = $1`;
const REVIEW_REPORT = `UPDATE missing_purchase_report SET status = 'reviewed', reviewed_by = $2,
  reviewed_at = now(), review_note = 'Compra encontrada' WHERE id = $1`;

describe("audit warnings (FR-015)", () => {
  it("lets staff close an open warning once, and nobody else", async () => {
    const id = await aWarning();
    expect(await asApp(team.owner.userId, REVIEW_WARNING, [id, team.owner.userId])).toBe(0);
    expect(await asApp(staff.userId, REVIEW_WARNING, [id, staff.userId])).toBe(1);
    expect(
      await asApp(
        staff.userId,
        `UPDATE audit_warning SET status = 'open', reviewed_at = NULL,
        note = NULL WHERE id = $1`,
        [id],
      ),
    ).toBe(0);
    expect(await asApp(staff.userId, REVIEW_WARNING, [id, staff.userId])).toBe(0);
  });

  it("keeps the other columns out of reach and refuses a review without a note", async () => {
    const id = await aWarning();
    await expect(
      asApp(staff.userId, `UPDATE audit_warning SET rule = 'heavy_day' WHERE id = $1`, [id]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asApp(
        staff.userId,
        `UPDATE audit_warning SET status = 'reviewed', reviewed_at = now()
        WHERE id = $1`,
        [id],
      ),
    ).rejects.toThrow(/audit_warning_review_shape/);
  });
});

describe("missing-purchase reports (FR-026)", () => {
  it("lets staff close a pending report once, and nobody else", async () => {
    const id = await aReport();
    expect(await asApp(team.owner.userId, REVIEW_REPORT, [id, team.owner.userId])).toBe(0);
    expect(await asApp(staff.userId, REVIEW_REPORT, [id, staff.userId])).toBe(1);
    expect(
      await asApp(
        staff.userId,
        `UPDATE missing_purchase_report SET status = 'pending',
        reviewed_at = NULL, review_note = NULL WHERE id = $1`,
        [id],
      ),
    ).toBe(0);
    await expect(
      asApp(
        staff.userId,
        `UPDATE missing_purchase_report SET approx_amount_crc = 1 WHERE id = $1`,
        [id],
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("invoice reviews (FR-022, FR-023)", () => {
  const insertReview = `INSERT INTO purchase_review (purchase_id, status, question, reviewed_by)
    VALUES ($1, $2, $3, $4)`;

  it("lets only staff record a review", async () => {
    const purchaseId = await aLivePurchase();
    await expect(
      asApp(team.owner.userId, insertReview, [purchaseId, "correct", null, team.owner.userId]),
    ).rejects.toThrow(/row-level security/);
    expect(
      await asApp(staff.userId, insertReview, [purchaseId, "correct", null, staff.userId]),
    ).toBe(1);
  });

  it("moves a clarification to correct, and nothing else", async () => {
    const purchaseId = await aLivePurchase();
    expect(
      await asApp(staff.userId, insertReview, [
        purchaseId,
        "clarification",
        "¿El monto?",
        staff.userId,
      ]),
    ).toBe(1);
    const toCorrect = `UPDATE purchase_review SET status = 'correct', reviewed_at = now()
      WHERE purchase_id = $1`;
    expect(await asApp(team.owner.userId, toCorrect, [purchaseId])).toBe(0);
    expect(await asApp(staff.userId, toCorrect, [purchaseId])).toBe(1);
    await expect(
      asApp(
        staff.userId,
        `UPDATE purchase_review SET status = 'clarification' WHERE purchase_id = $1`,
        [purchaseId],
      ),
    ).resolves.toBe(0);
    await expect(
      asApp(staff.userId, `UPDATE purchase_review SET question = 'Otra' WHERE purchase_id = $1`, [
        purchaseId,
      ]),
    ).rejects.toThrow(/permission denied/);
  });

  it("needs a question to ask for a clarification", async () => {
    const purchaseId = await aLivePurchase();
    await expect(
      asApp(staff.userId, insertReview, [purchaseId, "clarification", null, staff.userId]),
    ).rejects.toThrow(/purchase_review_question_shape/);
  });
});
