import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  AuditPage,
  AuditPurchaseDetail,
  AuditPurchaseRow,
  AuditWarningsPage,
  MissingReportRow,
} from "@guidesk/contracts";
import { adminCall, setAssurance, staffAccount } from "./admin-helpers.js";
import {
  after,
  aCode,
  aPurchase,
  aTill,
  type AuditPlace,
  type CodeOnFile,
  type Till,
} from "./audit-helpers.js";
import { insertBusiness, insertZone } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { seedTeam } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 033 US2 to US5 (T017, T021, T027, T030; FR-014 to FR-029, AC-SEC-001 to AC-SEC-005):
 * «Compras y auditoría» for staff only. Warnings and reports close once with a note, the pause
 * lifts after a passkey confirmation, invoices list flagged ones first with a location verdict and
 * never coordinates, «Pedir aclaración» writes to the business's owners, and a typed code finds
 * its purchases. Every write leaves an admin record. Fictional businesses in Arequipa.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff: { email: string; cookie: string; userId: string };
let other: { email: string; cookie: string; userId: string };
let place: AuditPlace;
let shop: Till;
let shopTwo: Till;
let ownerless: Till;
const OWNER = uniqueEmail("dueno-audit");

const AREQUIPA = { latitude: -16.409, longitude: -71.5375 };
/** 10:00 in Costa Rica on a day no other test uses. */
const MORNING = new Date("2026-04-07T16:00:00Z");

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

async function queuedEmails(to: string) {
  const { rows } = await db.query<{ data: { subject: string; text: string } }>(
    `SELECT data FROM pgboss.job WHERE name = 'email.send'
        AND data->>'template' = 'network.purchase_clarification' AND data->>'to' = $1`,
    [to],
  );
  return rows.map((row) => row.data);
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = await staffAccount(ctx, db, { passkey: true });
  other = await staffAccount(ctx, db, { passkey: true });
  await db.query(`UPDATE "user" SET name = 'Ana Revisora' WHERE id = $1`, [other.userId]);
  const team = await seedTeam(ctx, db, "auditoria");
  await insertZone(db, "arequipa-033a", "Arequipa", "LMA", AREQUIPA, 15);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa Arequipa Auditoría', ARRAY['es'], 'ready', 'manual', 'PE', 'America/Lima',
       $2, $3, $4)
     RETURNING id`,
    [team.workspaceId, AREQUIPA.latitude, AREQUIPA.longitude, team.owner.userId],
  );
  place = { workspaceId: team.workspaceId, propertyId: rows[0]!.id };
  shop = await aTill(
    db,
    await insertBusiness(db, { name: "Picantería Auditada", country: "PE", ...AREQUIPA }),
  );
  shopTwo = await aTill(
    db,
    await insertBusiness(db, { name: "Queso Helado Dos", country: "PE", ...AREQUIPA }),
  );
  ownerless = await aTill(
    db,
    await insertBusiness(db, { name: "Sin Dueño", country: "PE", ...AREQUIPA }),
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
});

describe("staff only (AC-SEC-001)", () => {
  it("hides every audit route from a signed-in non-staff account", async () => {
    const host = await signIn(ctx, uniqueEmail("no-staff-audit"));
    for (const [method, url] of [
      ["GET", "/warnings"],
      ["GET", "/missing-reports"],
      ["GET", "/purchases?tab=invoices"],
      ["GET", "/purchases/export?tab=invoices"],
      ["POST", "/codes/lookup"],
    ] as const) {
      const payload = method === "POST" ? { code: "LMA-AAAA-BBBB" } : undefined;
      expect((await call(method, url, payload, host)).statusCode).toBe(404);
    }
  });
});

describe("warnings (US2)", () => {
  let code: CodeOnFile;

  it("lists a heavy day with every business of that day and a masked code", async () => {
    code = await aCode(db, place);
    for (let i = 0; i < 6; i++) {
      await aPurchase(db, i % 2 === 0 ? shop : shopTwo, code, {
        deviceTime: after(MORNING, i * 30),
        ...AREQUIPA,
      });
    }
    const page = (await call("GET", "/warnings")).json() as AuditWarningsPage;
    const warning = page.items.find((item) => item.code?.codeId === code.codeId);
    expect(warning).toMatchObject({
      rule: "heavy_day",
      detail: { day: "2026-04-07", purchases: 6 },
      paused: false,
      review: null,
    });
    expect(warning!.code!.masked).toMatch(/^LMA-••••-[A-Z0-9]{4}$/);
    expect(warning!.code!.masked).not.toBe(code.code);
    expect(warning!.businesses.map((business) => business.name)).toEqual([
      "Queso Helado Dos",
      "Picantería Auditada",
    ]);
    expect(JSON.stringify(page)).not.toContain(code.code);
    expect(page.counts.warnings).toBeGreaterThanOrEqual(1);
  });

  it("closes once with a note, logged; the second reviewer sees who got there first", async () => {
    const page = (await call("GET", "/warnings")).json() as AuditWarningsPage;
    const warning = page.items.find((item) => item.code?.codeId === code.codeId)!;
    expect((await call("POST", `/warnings/${warning.id}/review`, { note: " " })).statusCode).toBe(
      422,
    );

    const first = await call(
      "POST",
      `/warnings/${warning.id}/review`,
      { note: "Familia grande" },
      other.cookie,
    );
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({ review: { by: "Ana Revisora", note: "Familia grande" } });

    const second = await call("POST", `/warnings/${warning.id}/review`, { note: "Otra nota" });
    expect(second.statusCode).toBe(409);
    expect(second.json()).toMatchObject({ code: "already_reviewed", by: "Ana Revisora" });

    expect(await adminRecords("warning.reviewed", warning.id)).toEqual([
      {
        staff_user_id: other.userId,
        before: { status: "open" },
        after: { status: "reviewed", note: "Familia grande" },
      },
    ]);
    const reviewed = (await call("GET", "/warnings?status=reviewed")).json() as AuditWarningsPage;
    expect(reviewed.items.some((item) => item.id === warning.id)).toBe(true);
    expect(reviewed.notRegistering).toEqual([]);
  });
});

describe("«Levantar pausa» (FR-016)", () => {
  it("needs a fresh passkey, ends the pause, logs it and refuses a business that is not paused", async () => {
    const key = `provider:business:${ownerless.businessId}`;
    await db.query(
      `INSERT INTO auth_lockout (key, failure_count, window_started_at, locked_until)
       VALUES ($1, 0, now(), 'infinity')`,
      [key],
    );
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO audit_warning (rule, business_id, detail) VALUES ('business_paused', $1, '{}')
       RETURNING id`,
      [ownerless.businessId],
    );
    const page = (await call("GET", "/warnings")).json() as AuditWarningsPage;
    expect(page.items.find((item) => item.id === rows[0]!.id)).toMatchObject({ paused: true });

    await setAssurance(db, staff.email, "passkey", "30 minutes");
    const stale = await call("POST", `/businesses/${ownerless.businessId}/pause/lift`);
    expect(stale.statusCode).toBe(403);
    expect(stale.json()).toMatchObject({ code: "step_up_required" });

    await setAssurance(db, staff.email, "passkey", "1 minute");
    const lifted = await call("POST", `/businesses/${ownerless.businessId}/pause/lift`);
    expect(lifted.statusCode).toBe(200);
    const { rows: locks } = await db.query(`SELECT 1 FROM auth_lockout WHERE key = $1`, [key]);
    expect(locks).toEqual([]);
    expect(await adminRecords("business.pause_lifted", ownerless.businessId)).toHaveLength(1);
    // The warning stays open until someone reviews it, now showing the business as unpaused.
    const later = (await call("GET", "/warnings")).json() as AuditWarningsPage;
    expect(later.items.find((item) => item.id === rows[0]!.id)).toMatchObject({ paused: false });

    const again = await call("POST", `/businesses/${ownerless.businessId}/pause/lift`);
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ code: "not_paused" });
  });
});

describe("invoices (US3)", () => {
  let near: string;
  let far: string;
  let late: string;

  it("lists flagged purchases first, with a verdict and both times but never coordinates", async () => {
    const code = await aCode(db, place);
    const day = new Date("2026-04-09T16:00:00Z");
    near = await aPurchase(db, shopTwo, code, { deviceTime: day, ...AREQUIPA, accuracyM: 20 });
    // 0.0025° of latitude is about 278 m; 40 m of accuracy leaves about 240 m past it.
    far = await aPurchase(db, shopTwo, code, {
      deviceTime: after(day, 60),
      latitude: AREQUIPA.latitude + 0.0025,
      longitude: AREQUIPA.longitude,
      accuracyM: 40,
    });
    late = await aPurchase(db, shopTwo, code, {
      deviceTime: after(day, 120),
      ...AREQUIPA,
      arrivesAfterSeconds: 3 * 60 * 60,
    });
    const page = (
      await call("GET", `/purchases?tab=invoices&businessId=${shopTwo.businessId}`)
    ).json() as AuditPage<AuditPurchaseRow>;
    const ids = page.items.map((item) => item.id);
    expect(ids.indexOf(far)).toBeLessThan(ids.indexOf(near));
    expect(ids.indexOf(late)).toBeLessThan(ids.indexOf(near));
    const byId = new Map(page.items.map((item) => [item.id, item]));
    expect(byId.get(near)).toMatchObject({
      location: { kind: "at_business" },
      late: false,
      review: "pending",
    });
    expect(byId.get(far)!.location).toEqual({ kind: "away", meters: 240 });
    expect(byId.get(late)).toMatchObject({ late: true });
    const text = JSON.stringify(page);
    expect(text).not.toMatch(/latitude|longitude|-16\.4|-71\.5/);
    expect(text).not.toContain(code.code);
  });

  it("exports the list it shows as a CSV, codes masked, no coordinates, logged (spec 039)", async () => {
    const path = `tab=invoices&businessId=${shopTwo.businessId}`;
    const listed = (await call("GET", `/purchases?${path}`)).json() as AuditPage<AuditPurchaseRow>;
    const response = await call("GET", `/purchases/export?${path}`);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers["content-type"]).toContain("text/csv");
    expect(response.headers["content-disposition"]).toContain("guidesk-compras-por-revisar.csv");
    expect(response.headers["cache-control"]).toBe("no-store");
    const lines = response.body
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(lines[0]).toBe(
      "purchase_id,business,made_at,received_at,code,total_crc,commission_crc,photo,location,distance_m,late,odd_time,code_warned,state,review",
    );
    // The same rows in the same order as the list, flagged first.
    expect(lines.slice(1).map((line) => line.split(",")[0])).toEqual(
      listed.items.map((item) => item.id),
    );
    expect(lines.find((line) => line.startsWith(far))).toMatch(
      new RegExp(
        `^${far},Queso Helado Dos,[^,]+,[^,]+,[A-Z]{2,3}-••••-[^,]{4},\\d+,\\d+,yes,away,240,no,no,no,registered,pending$`,
      ),
    );
    expect(response.body).not.toMatch(/latitude|longitude|-16\.4|-71\.5/);
    // Only this staff member's records: admin-access exports the same tab at the same time.
    const exported = await adminRecords("purchases.exported", "por-revisar");
    expect(exported.filter((record) => record.staff_user_id === staff.userId)).toEqual([
      expect.objectContaining({
        staff_user_id: staff.userId,
        after: expect.objectContaining({ tab: "invoices", purchases: listed.items.length }),
      }),
    ]);

    // A month of «Todas», with a business name a spreadsheet would run as a formula.
    const tricky = await aTill(
      db,
      await insertBusiness(db, { name: '=HYPERLINK("x") Arequipa', country: "PE", ...AREQUIPA }),
    );
    await aPurchase(db, tricky, await aCode(db, place), {
      deviceTime: new Date("2026-04-10T16:00:00Z"),
      ...AREQUIPA,
    });
    const month = await call(
      "GET",
      `/purchases/export?tab=all&month=2026-04&businessId=${tricky.businessId}`,
    );
    expect(month.statusCode, month.body).toBe(200);
    expect(month.headers["content-disposition"]).toContain("guidesk-compras-2026-04.csv");
    expect(month.body).toContain(`"'=HYPERLINK(""x"") Arequipa"`);
    expect((await call("GET", "/purchases/export?tab=all&page=2")).statusCode).toBe(422);
  });

  it("shows the photo through a short-lived link and the validation time", async () => {
    await db.query(
      `UPDATE invoice_photo SET status = 'ready',
              object_key = 'media/' || business_id || '/' || id || '/large.webp'
        WHERE id = (SELECT invoice_photo_id FROM purchase WHERE id = $1)`,
      [near],
    );
    const detail = (await call("GET", `/purchases/${near}`)).json() as AuditPurchaseDetail;
    expect(detail.photo?.url).toEqual(expect.any(String));
    expect(detail.validatedAt).toEqual(expect.any(String));
    expect(detail.businessContact).toBe(false);
    // Spec 039 (drawing 05, «Registrada por»): the till's access is a cashier.
    expect(detail.registeredBy).toBe("cashier");
  });

  it("keeps only the purchases without a receipt photo with photo=none (spec 039)", async () => {
    const code = await aCode(db, place);
    const bare = await aPurchase(db, shopTwo, code, {
      deviceTime: new Date("2026-04-09T19:30:00Z"),
      ...AREQUIPA,
      noPhoto: true,
    });
    const path = `/purchases?tab=invoices&businessId=${shopTwo.businessId}`;
    const none = (await call("GET", `${path}&photo=none`)).json() as AuditPage<AuditPurchaseRow>;
    expect(none.items.map((item) => item.id)).toEqual([bare]);
    expect(none.items[0]).toMatchObject({ hasPhoto: false, review: "pending" });
    const every = (await call("GET", path)).json() as AuditPage<AuditPurchaseRow>;
    expect(every.items.map((item) => item.id)).toEqual(expect.arrayContaining([bare, near, far]));
    expect((await call("GET", `${path}&photo=some`)).statusCode).toBe(422);
    const detail = (await call("GET", `/purchases/${bare}`)).json() as AuditPurchaseDetail;
    expect(detail).toMatchObject({ hasPhoto: false, photo: null, registeredBy: "cashier" });
    // Reviewed like any other, so the next tests read the list they read before.
    expect(
      (await call("POST", `/purchases/${bare}/review`, { outcome: "correct" })).statusCode,
    ).toBe(200);
  });

  it("«Factura correcta» closes it once, logged", async () => {
    const done = await call("POST", `/purchases/${near}/review`, { outcome: "correct" });
    expect(done.statusCode).toBe(200);
    expect(done.json()).toMatchObject({ review: "correct", reviewDetail: { question: null } });
    const again = await call("POST", `/purchases/${near}/review`, { outcome: "correct" });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ code: "already_reviewed" });
    expect(await adminRecords("purchase.invoice_correct", near)).toHaveLength(1);
  });

  it("«Pedir aclaración» writes to the owners only, then «Factura correcta» settles it", async () => {
    const code = await aCode(db, place);
    const asked = await aPurchase(db, shop, code, {
      deviceTime: new Date("2026-04-10T18:40:00Z"),
      totalCrc: 17_500,
      ...AREQUIPA,
    });
    const noOwner = await aPurchase(db, ownerless, code, {
      deviceTime: new Date("2026-04-10T19:40:00Z"),
      ...AREQUIPA,
    });
    const refused = await call("POST", `/purchases/${noOwner}/review`, {
      outcome: "clarification",
      question: "¿Monto?",
    });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ code: "no_recipients" });

    const question = "¿El monto es ₡17 500 o ₡7 500?";
    const sent = await call("POST", `/purchases/${asked}/review`, {
      outcome: "clarification",
      question,
    });
    expect(sent.statusCode).toBe(200);
    expect(sent.json()).toMatchObject({ review: "clarification", reviewDetail: { question } });
    const mail = await queuedEmails(OWNER);
    expect(mail).toHaveLength(1);
    expect(mail[0]!.text).toContain(question);
    expect(mail[0]!.text).toMatch(/₡17\s500/);
    expect(mail[0]!.text).toMatch(/LMA-••••-[A-Z0-9]{4}/);
    expect(mail[0]!.text).not.toContain(code.code);

    const twice = await call("POST", `/purchases/${asked}/review`, {
      outcome: "clarification",
      question,
    });
    expect(twice.statusCode).toBe(409);
    const settled = await call("POST", `/purchases/${asked}/review`, { outcome: "correct" });
    expect(settled.statusCode).toBe(200);
    expect(settled.json()).toMatchObject({ review: "correct", reviewDetail: { question } });
    expect(await adminRecords("purchase.clarification_requested", asked)).toEqual([
      expect.objectContaining({ after: { review: "clarification", question } }),
    ]);
    expect(await adminRecords("purchase.invoice_correct", asked)).toEqual([
      expect.objectContaining({ before: { review: "clarification" } }),
    ]);
  });

  it("leaves a cancelled purchase out of the list and refuses to review it", async () => {
    const code = await aCode(db, place);
    const cancelled = await aPurchase(db, shopTwo, code, {
      deviceTime: new Date("2026-04-11T16:00:00Z"),
      ...AREQUIPA,
    });
    await db.query(`UPDATE purchase SET cancelled_at = now() WHERE id = $1`, [cancelled]);
    const page = (
      await call("GET", `/purchases?tab=invoices&businessId=${shopTwo.businessId}`)
    ).json() as AuditPage<AuditPurchaseRow>;
    expect(page.items.map((item) => item.id)).not.toContain(cancelled);
    const refused = await call("POST", `/purchases/${cancelled}/review`, { outcome: "correct" });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ code: "purchase_cancelled" });
    expect(await adminRecords("purchase.invoice_correct", cancelled)).toHaveLength(0);
  });
});

describe("missing-purchase reports (US4)", () => {
  it("lists pending ones oldest first and closes them once with a note", async () => {
    const code = await aCode(db, place);
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO missing_purchase_report (workspace_id, benefit_code_id, business_id,
         purchase_date, approx_amount_crc, note, created_at)
       VALUES ($1, $2, $3, '2026-04-11', 12000, 'Pagué en efectivo', now() - interval '10 years'),
              ($1, $2, $3, '2026-04-12', 8000, null, now() - interval '9 years')
       RETURNING id`,
      [place.workspaceId, code.codeId, shop.businessId],
    );
    const page = (await call("GET", "/missing-reports")).json() as AuditPage<MissingReportRow>;
    expect(page.items.slice(0, 2).map((item) => item.id)).toEqual([rows[0]!.id, rows[1]!.id]);
    expect(page.items[0]).toMatchObject({
      business: { name: "Picantería Auditada" },
      purchaseDate: "2026-04-11",
      approxAmountCrc: 12_000,
      note: "Pagué en efectivo",
      review: null,
    });
    expect(JSON.stringify(page)).not.toContain(code.code);

    const closed = await call("POST", `/missing-reports/${rows[0]!.id}/review`, {
      note: "El comercio la registró tarde",
    });
    expect(closed.statusCode).toBe(200);
    expect(closed.json()).toMatchObject({ review: { note: "El comercio la registró tarde" } });
    expect(
      (await call("POST", `/missing-reports/${rows[0]!.id}/review`, { note: "x" })).statusCode,
    ).toBe(409);
    expect(await adminRecords("missing_report.reviewed", rows[0]!.id)).toHaveLength(1);
  });
});

describe("all purchases and a code's purchases (US5)", () => {
  it("finds a typed code and lists its purchases with the code in full", async () => {
    const code = await aCode(db, place);
    const one = await aPurchase(db, shop, code, {
      deviceTime: new Date("2026-04-13T16:00:00Z"),
      ...AREQUIPA,
    });
    const typed = code.code.replace(/-/g, " ").toLowerCase();
    const found = await call("POST", "/codes/lookup", { code: typed });
    expect(found.statusCode).toBe(200);
    expect(found.json()).toEqual({ codeId: code.codeId, code: code.code });
    expect((await call("POST", "/codes/lookup", { code: "LMA-ZZZZ-ZZZZ" })).statusCode).toBe(404);

    const page = (
      await call("GET", `/purchases?tab=all&codeId=${code.codeId}`)
    ).json() as AuditPage<AuditPurchaseRow>;
    expect(page.items.map((item) => item.id)).toEqual([one]);
    expect(page.items[0]!.code.masked).toBe(code.code);

    const month = (
      await call("GET", `/purchases?tab=all&month=2026-04&businessId=${shop.businessId}`)
    ).json() as AuditPage<AuditPurchaseRow>;
    expect(month.items.map((item) => item.id)).toContain(one);
    expect(JSON.stringify(month)).not.toContain(code.code);
  });

  it("pages 50 at a time, newest first by the phone's time", async () => {
    const till = await aTill(
      db,
      await insertBusiness(db, { name: "Chicharronería Cincuenta", country: "PE", ...AREQUIPA }),
    );
    const start = new Date("2026-05-04T14:00:00Z");
    const ids: string[] = [];
    for (let i = 0; i < 51; i++) {
      ids.push(
        await aPurchase(db, till, await aCode(db, place), {
          deviceTime: after(start, i * 30),
          ...AREQUIPA,
        }),
      );
    }
    const list = (page: number) =>
      call("GET", `/purchases?tab=all&month=2026-05&businessId=${till.businessId}&page=${page}`);
    const first = (await list(1)).json() as AuditPage<AuditPurchaseRow>;
    expect(first.items).toHaveLength(50);
    expect(first.hasMore).toBe(true);
    expect(first.items[0]!.id).toBe(ids[50]);
    const second = (await list(2)).json() as AuditPage<AuditPurchaseRow>;
    expect(second.items.map((item) => item.id)).toEqual([ids[0]]);
    expect(second.hasMore).toBe(false);
  });
});
