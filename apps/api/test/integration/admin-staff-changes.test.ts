import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  AuditPage,
  AuditPurchaseDetail,
  AuditRedemptionDetail,
  AuditRedemptionRow,
  PointsEntryView,
} from "@guidesk/contracts";
import { adminCall, setAssurance, staffAccount } from "./admin-helpers.js";
import {
  after,
  aCode,
  aPurchase,
  aRedemption,
  aTill,
  type AuditPlace,
  type Till,
} from "./audit-helpers.js";
import { insertBusiness, insertZone } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { seedTeam } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 033b US1 to US4 (T008, T015, T022, T024; FR-001 to FR-020, AC-SEC-001 to AC-SEC-005):
 * staff correct or cancel a purchase after the business's window and reverse a redemption, each
 * after a passkey confirmation, with one admin record, the owners' emails and the change in the
 * purchase's or redemption's detail. Fictional businesses in Bridgetown, where no other test file
 * puts any.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let pool: pg.Pool;
let staff: { email: string; cookie: string; userId: string };
let other: { email: string; cookie: string; userId: string };
let place: AuditPlace;
let demoPlace: AuditPlace;
let shop: Till;
let ownerless: Till;
let demoShop: Till;
const OWNER = uniqueEmail("dueno-cambios");

const BRIDGETOWN = { latitude: 13.0975, longitude: -59.6167 };
const TWO_HOURS_AGO = () => after(new Date(), -120);

const call = (method: "GET" | "POST", url: string, payload?: unknown, cookie = staff.cookie) =>
  adminCall(ctx, cookie, method, url, payload);

async function adminRecords(action: string, targetId: string) {
  const { rows } = await db.query<{ staff_user_id: string; before: unknown; after: unknown }>(
    `SELECT staff_user_id, before, after FROM admin_action
      WHERE action = $1 AND target_id = $2 ORDER BY created_at`,
    [action, targetId],
  );
  return rows;
}

async function queuedEmails(template: string, to: string) {
  const { rows } = await db.query<{ data: { subject: string; text: string } }>(
    `SELECT data FROM pgboss.job WHERE name = 'email.send'
        AND data->>'template' = $1 AND data->>'to' = $2 ORDER BY created_on`,
    [template, to],
  );
  return rows.map((row) => row.data);
}

async function anOldPurchase(till = shop, totalCrc = 10_000) {
  // A demo business only takes codes from demo houses (spec 031b FR-004).
  const code = await aCode(db, till === demoShop ? demoPlace : place);
  const purchaseId = await aPurchase(db, till, code, {
    deviceTime: TWO_HOURS_AGO(),
    totalCrc,
    ...BRIDGETOWN,
  });
  return { purchaseId, code };
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  pool = new pg.Pool({ connectionString: inject("databaseUrl"), max: 1 });
  staff = await staffAccount(ctx, db, { passkey: true });
  other = await staffAccount(ctx, db, { passkey: true });
  await db.query(`UPDATE "user" SET name = 'Ana Revisora' WHERE id = $1`, [staff.userId]);
  const team = await seedTeam(ctx, db, "cambios-staff");
  await insertZone(db, "bridgetown-033b", "Bridgetown", "BGI", BRIDGETOWN, 15);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa Bridgetown Prueba', ARRAY['es'], 'ready', 'manual', 'BB',
       'America/Barbados', $2, $3, $4)
     RETURNING id`,
    [team.workspaceId, BRIDGETOWN.latitude, BRIDGETOWN.longitude, team.owner.userId],
  );
  place = { workspaceId: team.workspaceId, propertyId: rows[0]!.id };
  const demoTeam = await seedTeam(ctx, db, "cambios-demo");
  await db.query(`UPDATE workspace SET demo = true WHERE id = $1`, [demoTeam.workspaceId]);
  const { rows: demoHouse } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa Demo BB', ARRAY['es'], 'ready', 'manual', 'BB',
       'America/Barbados', $2, $3, $4)
     RETURNING id`,
    [demoTeam.workspaceId, BRIDGETOWN.latitude, BRIDGETOWN.longitude, demoTeam.owner.userId],
  );
  demoPlace = { workspaceId: demoTeam.workspaceId, propertyId: demoHouse[0]!.id };
  shop = await aTill(
    db,
    await insertBusiness(db, { name: "Cou-cou Corregido", country: "BB", ...BRIDGETOWN }),
  );
  ownerless = await aTill(
    db,
    await insertBusiness(db, { name: "Sin Dueño BB", country: "BB", ...BRIDGETOWN }),
  );
  demoShop = await aTill(
    db,
    await insertBusiness(db, { name: "Demo BB", country: "BB", demo: true, ...BRIDGETOWN }),
  );
  await db.query(
    `INSERT INTO business_access (business_id, email, role, status, activated_at)
     VALUES ($1, $2, 'owner', 'active', now())`,
    [shop.businessId, OWNER],
  );
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
  await pool.end();
});

describe("who may change (AC-SEC-001, AC-SEC-002)", () => {
  it("hides the routes from a non-staff account and asks staff for a recent passkey", async () => {
    const { purchaseId, code } = await anOldPurchase();
    const redemptionId = await aRedemption(pool, shop, code, 5, 2_500);
    const host = await signIn(ctx, uniqueEmail("no-staff-cambios"));
    const writes = [
      [
        `/purchases/${purchaseId}/correct`,
        { totalCrc: 9_000, expectedTotalCrc: 10_000, reason: "x" },
      ],
      [`/purchases/${purchaseId}/cancel`, { expectedTotalCrc: 10_000, reason: "x" }],
      [`/redemptions/${redemptionId}/reverse`, { reason: "x" }],
    ] as const;
    expect((await call("GET", "/redemptions", undefined, host)).statusCode).toBe(404);
    expect((await call("GET", `/redemptions/${redemptionId}`, undefined, host)).statusCode).toBe(
      404,
    );
    for (const [url, body] of writes) {
      expect((await call("POST", url, body, host)).statusCode).toBe(404);
    }
    await setAssurance(db, other.email, "passkey", "2 hours");
    for (const [url, body] of writes) {
      const stale = await call("POST", url, body, other.cookie);
      expect(stale.statusCode, url).toBe(403);
      expect(stale.json()).toMatchObject({ code: "step_up_required", methods: ["passkey"] });
    }
    await setAssurance(db, other.email, "passkey", "1 minute");
    const { rows } = await db.query(`SELECT total_crc, cancelled_at FROM purchase WHERE id = $1`, [
      purchaseId,
    ]);
    expect(rows[0]).toEqual({ total_crc: 10_000, cancelled_at: null });
  });
});

describe("«Corregir monto» (US1)", () => {
  it("corrects past the window, records it and writes to the owners", async () => {
    const { purchaseId } = await anOldPurchase(shop, 10_000);
    const response = await call("POST", `/purchases/${purchaseId}/correct`, {
      totalCrc: 4_000,
      expectedTotalCrc: 10_000,
      reason: "La factura dice ₡4 000",
    });
    expect(response.statusCode, response.body).toBe(200);
    const detail = response.json<AuditPurchaseDetail>();
    expect(detail).toMatchObject({
      totalCrc: 4_000,
      state: "corrected",
      commissionRates: { guideskBp: 500, hostBp: 300 },
    });
    expect(detail.staffChanges).toEqual([
      {
        kind: "correction",
        totalBeforeCrc: 10_000,
        totalAfterCrc: 4_000,
        reason: "La factura dice ₡4 000",
        by: "Ana Revisora",
        at: expect.any(String),
      },
    ]);
    const records = await adminRecords("purchase.corrected", purchaseId);
    expect(records).toEqual([
      {
        staff_user_id: staff.userId,
        before: expect.objectContaining({ totalCrc: 10_000 }),
        after: { totalCrc: 4_000, reason: "La factura dice ₡4 000" },
      },
    ]);
    const emails = await queuedEmails("network.purchase_corrected", OWNER);
    expect(emails).toHaveLength(1);
    expect(emails[0]!.subject).toContain("Cou-cou Corregido: Guidesk corrigió una compra");
    expect(emails[0]!.text).toContain("Motivo: La factura dice ₡4 000");
    expect(emails[0]!.text).not.toMatch(/BGI-[A-Z0-9]{4}-[A-Z0-9]{4}/);
    // Corrected twice: both changes, newest first.
    const again = await call("POST", `/purchases/${purchaseId}/correct`, {
      totalCrc: 4_500,
      expectedTotalCrc: 4_000,
      reason: "Faltaba la propina",
    });
    expect(again.statusCode, again.body).toBe(200);
    expect(
      again.json<AuditPurchaseDetail>().staffChanges.map((change) => change.totalAfterCrc),
    ).toEqual([4_500, 4_000]);
  });

  it("refuses a stale total, the same total, a cancelled purchase and an unknown one", async () => {
    const { purchaseId } = await anOldPurchase(shop, 12_000);
    const stale = await call("POST", `/purchases/${purchaseId}/correct`, {
      totalCrc: 5_000,
      expectedTotalCrc: 11_000,
      reason: "Revisión",
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ code: "total_changed", totalCrc: 12_000 });
    const same = await call("POST", `/purchases/${purchaseId}/correct`, {
      totalCrc: 12_000,
      expectedTotalCrc: 12_000,
      reason: "Revisión",
    });
    expect(same.statusCode).toBe(422);
    expect(same.json()).toMatchObject({ code: "same_total" });
    const invalid = await call("POST", `/purchases/${purchaseId}/correct`, {
      totalCrc: 0,
      expectedTotalCrc: 12_000,
      reason: "",
    });
    expect(invalid.statusCode).toBe(422);
    expect(await adminRecords("purchase.corrected", purchaseId)).toEqual([]);
    const missing = await call("POST", `/purchases/${crypto.randomUUID()}/correct`, {
      totalCrc: 5_000,
      expectedTotalCrc: 12_000,
      reason: "Revisión",
    });
    expect(missing.statusCode).toBe(404);
  });

  it("saves the change without an email when the business has no owner", async () => {
    const { purchaseId } = await anOldPurchase(ownerless, 9_000);
    const response = await call("POST", `/purchases/${purchaseId}/correct`, {
      totalCrc: 6_000,
      expectedTotalCrc: 9_000,
      reason: "Monto mal digitado",
    });
    expect(response.statusCode, response.body).toBe(200);
    const { rows } = await db.query(
      `SELECT 1 FROM pgboss.job WHERE name = 'email.send'
         AND data->>'template' = 'network.purchase_corrected' AND data->>'subject' LIKE 'Sin Dueño BB%'`,
    );
    expect(rows).toEqual([]);
  });
});

describe("«Anular compra» (US3)", () => {
  it("cancels once, takes the points back and writes to the owners", async () => {
    const { purchaseId, code } = await anOldPurchase(shop, 15_000);
    const response = await call("POST", `/purchases/${purchaseId}/cancel`, {
      expectedTotalCrc: 15_000,
      reason: "Compra duplicada",
    });
    expect(response.statusCode, response.body).toBe(200);
    const detail = response.json<AuditPurchaseDetail>();
    expect(detail.state).toBe("cancelled");
    expect(detail.staffChanges).toEqual([
      expect.objectContaining({
        kind: "cancellation",
        totalBeforeCrc: 15_000,
        totalAfterCrc: null,
      }),
    ]);
    const { rows } = await db.query<{ n: number }>(
      `SELECT coalesce(sum(points), 0)::int AS n FROM points_entry WHERE purchase_id = $1`,
      [purchaseId],
    );
    expect(rows[0]!.n).toBe(0);
    expect(await adminRecords("purchase.cancelled", purchaseId)).toEqual([
      {
        staff_user_id: staff.userId,
        before: { cancelled: false, totalCrc: 15_000 },
        after: { cancelled: true, reason: "Compra duplicada" },
      },
    ]);
    const emails = await queuedEmails("network.purchase_cancelled", OWNER);
    expect(emails.some((email) => email.text.includes("Compra duplicada"))).toBe(true);
    for (const [url, body] of [
      [`/purchases/${purchaseId}/cancel`, { expectedTotalCrc: 15_000, reason: "Otra vez" }],
      [
        `/purchases/${purchaseId}/correct`,
        { totalCrc: 1_000, expectedTotalCrc: 15_000, reason: "Otra vez" },
      ],
    ] as const) {
      const refused = await call("POST", url, body);
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ code: "purchase_cancelled" });
    }
    void code;
  });
});

describe("«Canjes» and «Revertir canje» (US2)", () => {
  it("lists redemptions by month, business and code, leaving demo businesses out", async () => {
    const { code } = await anOldPurchase(shop, 20_000);
    const first = await aRedemption(pool, shop, code, 5, 2_500);
    const demo = await anOldPurchase(demoShop, 20_000);
    const demoRedemption = await aRedemption(pool, demoShop, demo.code, 5, 2_500);
    const listed = await call("GET", `/redemptions?businessId=${shop.businessId}`);
    expect(listed.statusCode, listed.body).toBe(200);
    const page = listed.json<AuditPage<AuditRedemptionRow>>();
    expect(page.items.map((row) => row.id)).toContain(first);
    expect(page.items.find((row) => row.id === first)).toMatchObject({
      business: { id: shop.businessId, name: "Cou-cou Corregido" },
      points: 5,
      reversed: false,
      code: { codeId: code.codeId, masked: expect.stringMatching(/^BGI-••••-/) },
    });
    const all = (await call("GET", "/redemptions")).json<AuditPage<AuditRedemptionRow>>();
    expect(all.items.map((row) => row.id)).not.toContain(demoRedemption);
    const withDemo = (await call("GET", "/redemptions?includeDemo=true")).json<
      AuditPage<AuditRedemptionRow>
    >();
    expect(withDemo.items.map((row) => row.id)).toContain(demoRedemption);
    const byCode = (await call("GET", `/redemptions?codeId=${code.codeId}`)).json<
      AuditPage<AuditRedemptionRow>
    >();
    expect(byCode.items).toEqual([expect.objectContaining({ id: first })]);
    expect(byCode.items[0]!.code.masked).toBe(code.code);
    const lastYear = (await call("GET", "/redemptions?month=2025-01")).json<
      AuditPage<AuditRedemptionRow>
    >();
    expect(lastYear.items.map((row) => row.id)).not.toContain(first);
    expect(JSON.stringify(page)).not.toContain("costCrc");
  });

  it("reverses once: the points come back, the record, the emails, the detail", async () => {
    const { code } = await anOldPurchase(shop, 10_000);
    const redemptionId = await aRedemption(pool, shop, code, 5, 2_500);
    const before = await call("GET", `/redemptions/${redemptionId}`);
    expect(before.statusCode, before.body).toBe(200);
    expect(before.json<AuditRedemptionDetail>()).toMatchObject({
      items: [{ name: "Taza de cerámica", points: 5 }],
      reversal: null,
      businessContact: true,
    });
    const response = await call("POST", `/redemptions/${redemptionId}/reverse`, {
      reason: "La taza no se entregó",
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json<AuditRedemptionDetail>()).toMatchObject({
      reversed: true,
      reversal: { reason: "La taza no se entregó", by: "Ana Revisora", at: expect.any(String) },
    });
    const { rows } = await db.query<{ n: number }>(
      `SELECT coalesce(sum(points), 0)::int AS n FROM points_entry WHERE benefit_code_id = $1`,
      [code.codeId],
    );
    expect(rows[0]!.n).toBe(10);
    expect(await adminRecords("redemption.reversed", redemptionId)).toEqual([
      {
        staff_user_id: staff.userId,
        before: { reversed: false, points: 5 },
        after: { reversed: true, reason: "La taza no se entregó" },
      },
    ]);
    const emails = await queuedEmails("network.redemption_reversed", OWNER);
    expect(emails.some((email) => email.text.includes("Taza de cerámica (5 puntos)"))).toBe(true);
    const again = await call(
      "POST",
      `/redemptions/${redemptionId}/reverse`,
      { reason: "Otra vez" },
      other.cookie,
    );
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ code: "already_reversed", by: "Ana Revisora" });
    expect(await adminRecords("redemption.reversed", redemptionId)).toHaveLength(1);
  });

  it("shows the guest a «reversal» entry named by the shop", async () => {
    const team = await seedTeam(ctx, db, "cambios-huesped");
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
         time_zone, latitude, longitude, created_by)
       VALUES ($1, 'Casa Huésped BB', ARRAY['es'], 'ready', 'manual', 'BB',
         'America/Barbados', $2, $3, $4)
       RETURNING id`,
      [team.workspaceId, BRIDGETOWN.latitude, BRIDGETOWN.longitude, team.owner.userId],
    );
    const guestPlace = { workspaceId: team.workspaceId, propertyId: rows[0]!.id };
    const code = await aCode(db, guestPlace);
    await aPurchase(db, shop, code, {
      deviceTime: TWO_HOURS_AGO(),
      totalCrc: 10_000,
      ...BRIDGETOWN,
    });
    const redemptionId = await aRedemption(pool, shop, code, 5, 2_500);
    expect(
      (await call("POST", `/redemptions/${redemptionId}/reverse`, { reason: "Error de caja" }))
        .statusCode,
    ).toBe(200);
    const { rows: entries } = await db.query<{ source: PointsEntryView["kind"]; name: string }>(
      `SELECT e.source, b.name FROM points_entry e
         JOIN redemption r ON r.id = e.redemption_id
         JOIN business b ON b.id = r.business_id
        WHERE e.benefit_code_id = $1 AND e.source = 'reversal'`,
      [code.codeId],
    );
    expect(entries).toEqual([{ source: "reversal", name: "Cou-cou Corregido" }]);
  });
});
