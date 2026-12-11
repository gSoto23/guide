import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { AdminCollections, AdminStatementRow } from "@guidesk/contracts";
import { addDays } from "@guidesk/domain";
import { adminCall, setAssurance, staffAccount } from "./admin-helpers.js";
import { insertBusiness, insertZone } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { insertStay, seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 031 US2 (T017; FR-011 to FR-017, AC-SEC-003, AC-SEC-005): «Cobros a comercios» for staff
 * only: the month's tiles and rows, payments recorded after a passkey check and logged with the
 * values before and after, Guidesk paying a shop, undoing a payment unless a payout depends on it,
 * call notes, and the accounting export with formula cells neutralized. Fictional businesses in
 * Paraguay, where no other test file puts any; statements are inserted as the month close would.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff: { email: string; cookie: string; userId: string };
let team: TeamWorkspace;
let property = "";

const MONTH = "2026-10";
const ASUNCION = { latitude: -25.2637, longitude: -57.5759 };

async function aBusiness(name: string): Promise<string> {
  return insertBusiness(db, { name, country: "PY", ...ASUNCION });
}

interface StatementSeed {
  commission: number;
  credits?: number;
  status?: "sent" | "overdue" | "paid";
  paid?: { on: string; method: "transfer" | "sinpe_movil" | "none" };
  reminders?: 0 | 1 | 2;
  month?: string;
}

/** An issued statement, as the month close inserts it. */
async function aStatement(businessId: string, seed: StatementSeed): Promise<string> {
  const credits = seed.credits ?? 0;
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc,
       commission_crc, credits_crc, total_crc, invoice_reference, status, due_on, issued_at,
       paid_on, paid_method, reminder_1_at, reminder_2_at)
     VALUES ($1, $2, 1, 10000, $3, $4, $12, $5, $6, $7::date,
       '2026-11-01T08:00:00Z', $8, $9, $10, $11)
     RETURNING id`,
    [
      businessId,
      seed.month ?? MONTH,
      seed.commission,
      credits,
      `SIM-${(seed.month ?? MONTH).replace("-", "")}-${String(Math.floor(Math.random() * 1e6)).padStart(6, "0")}`,
      seed.status ?? "sent",
      `${seed.month === undefined ? "2026-11" : seed.month}-10`,
      seed.paid?.on ?? null,
      seed.paid?.method ?? null,
      (seed.reminders ?? 0) >= 1 ? "2026-11-11T12:00:00Z" : null,
      (seed.reminders ?? 0) >= 2 ? "2026-11-15T12:00:00Z" : null,
      seed.commission - credits,
    ],
  );
  return rows[0]!.id;
}

const call = (
  method: "GET" | "POST" | "DELETE",
  url: string,
  payload?: unknown,
  cookie = staff.cookie,
) => adminCall(ctx, cookie, method, url, payload);

async function adminLog(statementId: string) {
  const { rows } = await db.query<{ action: string; before: unknown; after: unknown }>(
    `SELECT action, before, after FROM admin_action
     WHERE target_kind = 'statement' AND target_id = $1 ORDER BY created_at`,
    [statementId],
  );
  return rows;
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = await staffAccount(ctx, db, { passkey: true });
  team = await seedTeam(ctx, db, "cobros");
  await insertZone(db, "asuncion-031", "Asunción", "ASU", ASUNCION, 15);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa Asunción Prueba', ARRAY['es'], 'ready', 'manual', 'PY',
       'America/Asuncion', $2, $3, $4)
     RETURNING id`,
    [team.workspaceId, ASUNCION.latitude, ASUNCION.longitude, team.owner.userId],
  );
  property = rows[0]!.id;
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("GET /v1/admin/collections (FR-011)", () => {
  it("lists the month's statements with tiles, overdue first, and who to call", async () => {
    const paid = await aBusiness("Café Asunción Pagado");
    const late = await aBusiness("Soda Asunción Vencida");
    const call2 = await aBusiness("Bar Asunción Llamar");
    const shop = await aBusiness("Tienda Asunción");
    await aStatement(paid, {
      commission: 12_000,
      status: "paid",
      paid: { on: "2026-11-04", method: "sinpe_movil" },
    });
    await aStatement(late, { commission: 5_000, status: "overdue", reminders: 1 });
    await aStatement(call2, { commission: 3_000, status: "overdue", reminders: 2 });
    await aStatement(shop, { commission: 1_000, credits: 4_000 });
    await db.query(
      `INSERT INTO business_access (business_id, email, role) VALUES ($1, $2, 'owner')`,
      [late, uniqueEmail("dueno-cobros")],
    );

    const response = await call("GET", `/collections?month=${MONTH}`);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const body = response.json<AdminCollections>();
    const mine = body.statements.filter((row) => row.business.name.includes("Asunción"));
    expect(mine.map((row) => [row.business.name, row.display])).toEqual([
      ["Bar Asunción Llamar", "call"],
      ["Soda Asunción Vencida", "overdue"],
      ["Tienda Asunción", "guidesk_pays"],
      ["Café Asunción Pagado", "paid"],
    ]);
    expect(mine[1]).toMatchObject({ reminders: 1, hasOwnerEmail: true, totalCrc: 5_000 });
    expect(mine[2]).toMatchObject({ commissionCrc: 1_000, creditsCrc: 4_000, totalCrc: -3_000 });
    expect(mine[0]!.hasOwnerEmail).toBe(false);
    expect(body.issuedOn).toBe("2026-11-01");
    expect(body.tiles.collected).toEqual({ amountCrc: 12_000, count: 1 });
    expect(body.tiles.overdue).toEqual({ amountCrc: 8_000, count: 2 });
    expect(body.tiles.commissions.count).toBe(body.statements.length);
  });
});

describe("payments (FR-012, FR-013, FR-016, AC-SEC-003)", () => {
  it("records a payment only after a recent passkey check, once, and logs it", async () => {
    const business = await aBusiness("Soda Asunción Marcar");
    const id = await aStatement(business, { commission: 4_750, status: "overdue" });
    const body = { paidOn: "2026-11-04", method: "sinpe_movil" };

    await setAssurance(db, staff.email, "passkey", "11 minutes");
    const stale = await call("POST", `/statements/${id}/payment`, body);
    expect(stale.statusCode).toBe(403);
    expect(stale.json()).toMatchObject({ code: "step_up_required" });
    await setAssurance(db, staff.email, "passkey", "1 minute");

    expect(
      (await call("POST", `/statements/${id}/payment`, { ...body, paidOn: "2099-01-01" }))
        .statusCode,
    ).toBe(422);
    expect(
      (await call("POST", `/statements/${id}/payment`, { ...body, paidOn: "2026-09-30" }))
        .statusCode,
    ).toBe(422);

    // Two staff marking at once record one payment.
    const [first, second] = await Promise.all([
      call("POST", `/statements/${id}/payment`, body),
      call("POST", `/statements/${id}/payment`, body),
    ]);
    expect([first.statusCode, second.statusCode].sort()).toEqual([200, 409]);
    const done = [first, second].find((response) => response.statusCode === 200)!;
    expect(done.json<AdminStatementRow>()).toMatchObject({
      status: "paid",
      display: "paid",
      paidOn: "2026-11-04",
      paidMethod: "sinpe_movil",
    });
    expect(await adminLog(id)).toEqual([
      {
        action: "statement.paid",
        before: { status: "overdue", paidOn: null, paidMethod: null },
        after: { status: "paid", paidOn: "2026-11-04", paidMethod: "sinpe_movil" },
      },
    ]);
  });

  it("records that Guidesk paid a shop whose total is negative", async () => {
    const shop = await aBusiness("Souvenirs Asunción");
    const id = await aStatement(shop, { commission: 500, credits: 5_500 });
    const response = await call("POST", `/statements/${id}/payment`, {
      paidOn: "2026-11-08",
      method: "transfer",
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json<AdminStatementRow>()).toMatchObject({
      display: "guidesk_paid",
      totalCrc: -5_000,
    });
  });

  it("undoes a payment by date, and refuses once a payout depends on it", async () => {
    const business = await aBusiness("Soda Asunción Deshacer");
    const id = await aStatement(business, {
      commission: 1_600,
      status: "paid",
      paid: { on: "2026-11-05", method: "transfer" },
    });
    const undone = await call("DELETE", `/statements/${id}/payment`);
    expect(undone.statusCode, undone.body).toBe(200);
    // Due on 10 November, so it is overdue today.
    expect(undone.json<AdminStatementRow>()).toMatchObject({ status: "overdue", paidOn: null });
    expect((await call("DELETE", `/statements/${id}/payment`)).statusCode).toBe(409);
    expect((await adminLog(id)).map((row) => row.action)).toEqual(["statement.payment_undone"]);

    // A purchase on the statement whose host share sits in a payout.
    const purchaseId = await aPurchase(business);
    await db.query(
      `INSERT INTO business_statement_line (statement_id, kind, amount_crc, purchase_id)
       VALUES ($1, 'purchase', 1600, $2)`,
      [id, purchaseId],
    );
    await db.query(
      `UPDATE business_statement SET status = 'paid', paid_on = '2026-11-06', paid_method = 'transfer'
       WHERE id = $1`,
      [id],
    );
    await db.query(
      `WITH batch AS (
         INSERT INTO payout_batch (payout_on, created_by) VALUES ('2099-12-31', $1) RETURNING id),
       p AS (
         INSERT INTO payout (batch_id, workspace_id, amount_crc, details_hint)
         SELECT batch.id, $2, 600, 'IBAN ···· 1234' FROM batch RETURNING id)
       INSERT INTO payout_line (payout_id, host_earning_id, amount_crc)
       SELECT p.id, e.id, e.amount_crc FROM p, host_earning e WHERE e.purchase_id = $3`,
      [staff.userId, team.workspaceId, purchaseId],
    );
    const refused = await call("DELETE", `/statements/${id}/payment`);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ code: "payout_depends" });
    await db.query(
      `DELETE FROM payout_line WHERE payout_id IN (SELECT id FROM payout WHERE workspace_id = $1)`,
      [team.workspaceId],
    );
    await db.query(`DELETE FROM payout WHERE workspace_id = $1`, [team.workspaceId]);
    await db.query(`DELETE FROM payout_batch WHERE payout_on = '2099-12-31'`);
  });
});

describe("calls and the export (FR-015, FR-017)", () => {
  it("records a call with a short note and who made it", async () => {
    const business = await aBusiness("Soda Asunción Llamada");
    const id = await aStatement(business, { commission: 2_000, status: "overdue", reminders: 2 });
    expect(
      (await call("POST", `/statements/${id}/call`, { note: "x".repeat(301) })).statusCode,
    ).toBe(422);
    const response = await call("POST", `/statements/${id}/call`, { note: "Paga el viernes" });
    expect(response.statusCode, response.body).toBe(200);
    const row = response.json<AdminStatementRow>();
    expect(row.call).toMatchObject({ note: "Paga el viernes" });
    expect(row.call!.by.length).toBeGreaterThan(0);
    expect((await adminLog(id)).map((entry) => entry.action)).toEqual(["statement.called"]);
  });

  it("exports the month for accounting with formula cells neutralized, and logs it", async () => {
    const tricky = await aBusiness('=HYPERLINK("x") Asunción');
    await aStatement(tricky, { commission: 900, month: "2026-09" });
    const response = await call("GET", "/collections/export?month=2026-09");
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers["content-type"]).toContain("text/csv");
    expect(response.headers["content-disposition"]).toContain("guidesk-cobros-2026-09.csv");
    const lines = response.body.replace(/^\uFEFF/, "").trim().split("\r\n");
    expect(lines[0]).toBe(
      "business,month,invoice_reference,commission_crc,credits_crc,total_crc,status,due_on,paid_on,paid_method",
    );
    expect(lines).toContainEqual(
      expect.stringMatching(
        /^"'=HYPERLINK\(""x""\) Asunción",2026-09,SIM-202609-\d{6},900,0,900,sent,2026-09-10,,$/,
      ),
    );
    const { rows } = await db.query(
      `SELECT 1 FROM admin_action WHERE action = 'collections.exported' AND target_id = '2026-09'`,
    );
    expect(rows).toHaveLength(1);
  });
});

describe("who reaches A5 (contracts role matrix, AC-SEC-005)", () => {
  it("answers not found to everyone but staff, and 401 when signed out", async () => {
    const business = await aBusiness("Soda Asunción Roles");
    const id = await aStatement(business, { commission: 1_000 });
    const owner = uniqueEmail("dueno-roles");
    await db.query(
      `INSERT INTO business_access (business_id, email, role) VALUES ($1, $2, 'owner')`,
      [business, owner],
    );
    const businessOwner = await signIn(ctx, owner);
    for (const cookie of [team.owner.cookie, team.admin.cookie, team.agent.cookie, businessOwner]) {
      expect((await call("GET", "/collections", undefined, cookie)).statusCode).toBe(404);
      expect((await call("GET", "/collections/export", undefined, cookie)).statusCode).toBe(404);
      expect(
        (
          await call(
            "POST",
            `/statements/${id}/payment`,
            { paidOn: "2026-11-04", method: "transfer" },
            cookie,
          )
        ).statusCode,
      ).toBe(404);
    }
    const signedOut = await ctx.fastify.inject({ method: "GET", url: "/api/v1/admin/collections" });
    expect(signedOut.statusCode).toBe(401);
  });
});

/** A purchase at `businessId` on a stay of the test's house, inserted as a cashier's would be. */
async function aPurchase(businessId: string): Promise<string> {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion" }).format(
    new Date(),
  );
  const stayId = await insertStay(db, team.workspaceId, property, {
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
    [businessId, uniqueEmail("caja-cobros")],
  );
  const { access, offer } = rows[0]!;
  const { rows: validations } = await db.query<{ id: string }>(
    `INSERT INTO code_validation (business_id, business_access_id, result, code, benefit_code_id,
       workspace_id, offer_id)
     VALUES ($1, $2, 'valid', $3, $4, $5, $6) RETURNING id`,
    [businessId, access, code.code, code.id, team.workspaceId, offer],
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
     VALUES ($1, $2, gen_random_uuid(), 20000, $3, $4, $5, 10, now(), $6) RETURNING id`,
    [businessId, validations[0]!.id, photos[0]!.id, ASUNCION.latitude, ASUNCION.longitude, access],
  );
  return purchases[0]!.id;
}
