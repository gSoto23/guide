import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  AdminPayoutBatch,
  AdminPayoutHost,
  AdminPayouts,
  HostEarnings,
} from "@guidesk/contracts";
import { costaRicaDate, nextMonthOf, payoutDateOn, payoutReference } from "@guidesk/domain";
import { adminCall, setAssurance, staffAccount } from "./admin-helpers.js";
import { insertBusiness, insertZone } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { api, newOwner } from "./invitation-helpers.js";
import { insertPurchase, type PurchasePlace } from "./money-helpers.js";
import { queryCounter } from "./provider-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 031 US5 (T032; FR-031 to FR-038): «Pagos a anfitriones» (A6). Five fictional hosts in Georgetown,
 * Guyana, where no other test file puts any, each with one purchase 120 days ago: A (₡9,400,
 * SINPE Móvil) and E (₡5,500, IBAN) are ready, B (₡3,000) passes to next month, C (₡6,000) has no
 * details, and D's business has not paid its statement. Staff ask C for details, export the bank
 * list (which freezes A and E once, even when two exports race), pay A and release E, whose share
 * returns to the next batch. Decrypted values appear in the CSV only. Made-up numbers only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff: Awaited<ReturnType<typeof staffAccount>>;

const GEORGETOWN = { latitude: 6.801, longitude: -58.155 };
const TIME_ZONE = "America/Guyana";
const MADE_AT = new Date(
  `${costaRicaDate(new Date(Date.now() - 120 * 86_400_000))}T12:00:00-06:00`,
);
const MONTH = costaRicaDate(MADE_AT).slice(0, 7);
const TODAY = costaRicaDate(new Date());
const PAYOUT_ON = payoutDateOn(TODAY);

const SINPE = {
  method: "sinpe_movil",
  number: "8888 5634",
  holderName: "Ana Prueba Mora",
  holderId: "1-0234-0567",
};
const IBAN = {
  method: "iban",
  number: "CR05 0152 0200 1026 2840 66",
  holderName: "Luis Prueba Vargas",
  holderId: "203450678",
};
const SECRETS = [
  "88885634",
  "Ana Prueba Mora",
  "102340567",
  "CR05015202001026284066",
  "Luis Prueba Vargas",
  "203450678",
];

interface Host {
  name: string;
  email: string;
  cookie: string;
  workspaceId: string;
  purchaseId: string;
}
const hosts: Record<"a" | "b" | "c" | "d" | "e", Host> = {} as never;
let paidBusiness: string;

const call = (method: "GET" | "POST", url: string, payload?: unknown, cookie = staff.cookie) =>
  adminCall(ctx, cookie, method, url, payload);

async function payouts(): Promise<AdminPayouts> {
  const response = await call("GET", "/payouts");
  expect(response.statusCode, response.body).toBe(200);
  expect(response.headers["cache-control"]).toBe("no-store");
  return response.json<AdminPayouts>();
}

const lineOf = (body: AdminPayouts, host: Host): AdminPayoutHost | undefined =>
  body.hosts.find((line) => line.workspaceId === host.workspaceId);

async function aHost(key: keyof typeof hosts, name: string, totalCrc: number, businessId: string) {
  const owner = await newOwner(ctx, `pagos-${key}`);
  const { rows: users } = await db.query<{ id: string }>(`SELECT id FROM "user" WHERE email = $1`, [
    owner.email,
  ]);
  await db.query(`UPDATE workspace SET name = $2 WHERE id = $1`, [owner.workspaceId, name]);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, 'Casa Georgetown Prueba', ARRAY['es'], 'ready', 'manual', 'GY', $2, $3, $4, $5)
     RETURNING id`,
    [owner.workspaceId, TIME_ZONE, GEORGETOWN.latitude, GEORGETOWN.longitude, users[0]!.id],
  );
  const place: PurchasePlace = {
    workspaceId: owner.workspaceId,
    propertyId: rows[0]!.id,
    timeZone: TIME_ZONE,
    ...GEORGETOWN,
  };
  const purchaseId = await insertPurchase(db, place, businessId, { totalCrc, madeAt: MADE_AT });
  hosts[key] = { name, ...owner, purchaseId };
}

/** The month's statement of a business with these purchases on it, as the close issues it. */
async function aStatement(businessId: string, purchaseIds: string[], status: "sent" | "paid") {
  const paid = status === "paid";
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO business_statement (business_id, month, purchases_count, sales_crc,
       commission_crc, credits_crc, total_crc, invoice_reference, status, due_on, issued_at,
       paid_on, paid_method)
     VALUES ($1, $2, 1, 20000, 1000, 0, 1000, $3, $4, $5::date, now(), $6, $7) RETURNING id`,
    [
      businessId,
      MONTH,
      `SIM-${MONTH.replace("-", "")}-${String(Math.floor(Math.random() * 1e6)).padStart(6, "0")}`,
      status,
      `${nextMonthOf(MONTH)}-10`,
      paid ? `${nextMonthOf(MONTH)}-05` : null,
      paid ? "transfer" : null,
    ],
  );
  await db.query(
    `INSERT INTO business_statement_line (statement_id, kind, purchase_id, amount_crc)
     SELECT $1, 'purchase', id, 1000 FROM unnest($2::uuid[]) AS id`,
    [rows[0]!.id, purchaseIds],
  );
}

async function saveDetails(host: Host, details: object) {
  const response = await api(
    ctx,
    "PUT",
    `/api/v1/workspaces/${host.workspaceId}/payout-details`,
    host.cookie,
    details,
  );
  expect(response.statusCode, response.body).toBe(200);
}

async function earningsOf(host: Host): Promise<HostEarnings> {
  const response = await api(
    ctx,
    "GET",
    `/api/v1/workspaces/${host.workspaceId}/earnings?month=${MONTH}`,
    host.cookie,
  );
  expect(response.statusCode, response.body).toBe(200);
  return response.json<HostEarnings>();
}

async function queuedEmails(template: string, to: string) {
  const { rows } = await db.query<{ data: { text: string } }>(
    `SELECT data FROM pgboss.job WHERE name = 'email.send' AND data->>'template' = $1
       AND data->>'to' = $2`,
    [template, to],
  );
  return rows.map((row) => row.data.text);
}

async function adminRecords(action: string, targetId: string) {
  const { rows } = await db.query<{ after: Record<string, unknown> }>(
    `SELECT after FROM admin_action WHERE action = $1 AND target_id = $2 ORDER BY created_at`,
    [action, targetId],
  );
  return rows.map((row) => row.after);
}

function csvRows(csv: string): string[][] {
  return csv
    .replace(/^\uFEFF/, "")
    .trim()
    .split("\r\n")
    .map((line) => line.split(","));
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = await staffAccount(ctx, db, { passkey: true });
  await insertZone(db, "georgetown-031", "Georgetown", "GYP", GEORGETOWN, 15);
  paidBusiness = await insertBusiness(db, {
    name: "Soda Georgetown Pagos",
    country: "GY",
    ...GEORGETOWN,
  });
  const late = await insertBusiness(db, {
    name: "Café Georgetown Atrasado",
    country: "GY",
    ...GEORGETOWN,
  });
  // 3 % of each total: ₡9,400, ₡3,000, ₡6,000, ₡1,500 and ₡5,500.
  await aHost("a", "Anfitriona A Georgetown", 313_334, paidBusiness);
  await aHost("b", "Anfitrión B Georgetown", 100_000, paidBusiness);
  await aHost("c", "Anfitriona C Georgetown", 200_000, paidBusiness);
  await aHost("d", "Anfitrión D Georgetown", 50_000, late);
  await aHost("e", "Anfitriona E Georgetown", 183_334, paidBusiness);
  await aStatement(
    paidBusiness,
    [hosts.a.purchaseId, hosts.b.purchaseId, hosts.c.purchaseId, hosts.e.purchaseId],
    "paid",
  );
  await aStatement(late, [hosts.d.purchaseId], "sent");
  await saveDetails(hosts.a, SINPE);
  await saveDetails(hosts.e, IBAN);
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("GET /v1/admin/payouts (US5 acceptance 1 and 2; FR-031, FR-032)", () => {
  it("lists each host with a share due by the payout date once, with its status", async () => {
    const body = await payouts();
    expect(body.payoutOn).toBe(PAYOUT_ON);
    expect(lineOf(body, hosts.a)).toEqual<AdminPayoutHost>({
      workspaceId: hosts.a.workspaceId,
      name: "Anfitriona A Georgetown",
      hint: "SINPE Móvil ···· 5634",
      purchases: 1,
      amountCrc: 9_400,
      waitingCrc: 0,
      status: "ready",
      waitingFor: null,
      waitingBusinesses: [],
      rollsTo: null,
      detailsRequestedAt: null,
    });
    expect(lineOf(body, hosts.e)).toMatchObject({
      status: "ready",
      amountCrc: 5_500,
      hint: "IBAN ···· 4066",
    });
    expect(lineOf(body, hosts.b)).toMatchObject({
      status: "rolls_over",
      amountCrc: 3_000,
      rollsTo: nextMonthOf(PAYOUT_ON.slice(0, 7)),
    });
    expect(lineOf(body, hosts.c)).toMatchObject({
      status: "missing_details",
      amountCrc: 6_000,
      hint: null,
    });
    // Spec 039 review: a host who waits shows every share due by the payout, the unpaid one too.
    expect(lineOf(body, hosts.d)).toMatchObject({
      status: "waiting",
      purchases: 1,
      amountCrc: 1_500,
      waitingCrc: 1_500,
      waitingFor: "Café Georgetown Atrasado",
      waitingBusinesses: ["Café Georgetown Atrasado"],
    });
    expect(body.tiles.ready.amountCrc).toBeGreaterThanOrEqual(14_900);
    // Each tile adds up its rows, so «Espera a comercios» says what the rows under it say.
    for (const [tile, status] of [
      ["ready", "ready"],
      ["waiting", "waiting"],
      ["rollsOver", "rolls_over"],
    ] as const) {
      const rows = body.hosts.filter((host) => host.status === status);
      expect(body.tiles[tile], tile).toEqual({
        amountCrc: rows.reduce((sum, host) => sum + host.amountCrc, 0),
        count: rows.length,
      });
    }
    expect(SECRETS.some((secret) => JSON.stringify(body).includes(secret))).toBe(false);
  });

  it("reads any number of hosts in a fixed number of queries", async () => {
    const count = queryCounter(ctx);
    // The staff session checks alone: a malformed batch id stops before the service.
    const baseline = await count(async () => {
      expect(
        (await call("POST", "/payouts/batches/x/paid", { paidOn: TODAY, payoutIds: [] }))
          .statusCode,
      ).toBe(404);
    });
    const reading = await count(async () => {
      await payouts();
    });
    expect(reading - baseline).toBeLessThanOrEqual(5);
  });
});

describe("POST /v1/admin/payouts/request-details (US5 acceptance 3; FR-033)", () => {
  it("emails the owners of a host missing details once a week, and logs it", async () => {
    const asked = await call("POST", "/payouts/request-details", {
      workspaceId: hosts.c.workspaceId,
    });
    expect(asked.statusCode, asked.body).toBe(200);
    expect(asked.json()).toHaveProperty("requestedAt");
    const mail = await queuedEmails("payout.details_request", hosts.c.email);
    expect(mail).toHaveLength(1);
    // `\s` already covers the no-break and narrow spaces of a formatted amount.
    expect(mail[0]).toMatch(/6[\s.,]?000/);
    expect(await adminRecords("payout.details_requested", hosts.c.workspaceId)).toEqual([
      { amountCrc: 6_000 },
    ]);

    const again = await call("POST", "/payouts/request-details", {
      workspaceId: hosts.c.workspaceId,
    });
    expect(again.statusCode).toBe(429);
    expect(again.json()).toMatchObject({ code: "details_requested_recently" });
    const ready = await call("POST", "/payouts/request-details", {
      workspaceId: hosts.a.workspaceId,
    });
    expect(ready.statusCode).toBe(409);
    expect(ready.json()).toMatchObject({ code: "details_not_needed" });
    expect(lineOf(await payouts(), hosts.c)?.detailsRequestedAt).toBeTruthy();
    expect(await queuedEmails("payout.details_request", hosts.c.email)).toHaveLength(1);
  });
});

describe("the bank export and «Marcar como pagados» (US5 acceptance 4 to 6; FR-034 to FR-037)", () => {
  let batch: AdminPayoutBatch;

  it("asks for a recent passkey before exporting", async () => {
    await setAssurance(db, staff.email, "passkey", "11 minutes");
    const stale = await call("POST", "/payouts/export");
    expect(stale.statusCode).toBe(403);
    expect(stale.json()).toMatchObject({ code: "step_up_required" });
    await setAssurance(db, staff.email, "passkey", "1 minute");
  });

  it("freezes the ready hosts once, even when two exports race, and the CSV holds their accounts", async () => {
    const [first, second] = await Promise.all([
      call("POST", "/payouts/export"),
      call("POST", "/payouts/export"),
    ]);
    expect(first.statusCode, first.body).toBe(200);
    expect(second.statusCode, second.body).toBe(200);
    expect(first.headers["content-type"]).toContain("text/csv");
    expect(first.headers["content-disposition"]).toBe(
      `attachment; filename="guidesk-pagos-${PAYOUT_ON}.csv"`,
    );
    expect(first.headers["cache-control"]).toBe("no-store");
    expect(second.body).toBe(first.body);

    const body = await payouts();
    batch = body.pendingBatch!;
    expect(batch).toMatchObject({ payoutOn: PAYOUT_ON, status: "pending", exportCount: 2 });
    const mine = batch.payouts.filter((payout) =>
      [hosts.a.workspaceId, hosts.e.workspaceId].includes(payout.workspaceId ?? ""),
    );
    expect(mine.map((payout) => [payout.name, payout.amountCrc, payout.hint])).toEqual([
      ["Anfitriona A Georgetown", 9_400, "SINPE Móvil ···· 5634"],
      ["Anfitriona E Georgetown", 5_500, "IBAN ···· 4066"],
    ]);
    // Frozen hosts leave the live list; the others stay as they were.
    expect(lineOf(body, hosts.a)).toBeUndefined();
    expect(lineOf(body, hosts.c)?.status).toBe("missing_details");

    const [header, ...rows] = csvRows(first.body);
    expect(header).toEqual([
      "holder_name",
      "holder_id",
      "method",
      "account",
      "amount_crc",
      "reference",
    ]);
    expect(rows).toHaveLength(batch.payouts.length);
    const payoutA = mine[0]!;
    const payoutE = mine[1]!;
    expect(rows).toContainEqual([
      "Ana Prueba Mora",
      "102340567",
      "sinpe_movil",
      "88885634",
      "9400",
      payoutReference(PAYOUT_ON, payoutA.id),
    ]);
    expect(rows).toContainEqual([
      "Luis Prueba Vargas",
      "203450678",
      "iban",
      "CR05015202001026284066",
      "5500",
      payoutReference(PAYOUT_ON, payoutE.id),
    ]);

    const records = await adminRecords("payout.exported", batch.id);
    expect(records.map((record) => record.frozen)).toEqual([true, false]);
    expect(SECRETS.some((secret) => JSON.stringify(records).includes(secret))).toBe(false);
    expect((await earningsOf(hosts.a)).rows[0]).toMatchObject({
      status: "frozen",
      payoutOn: PAYOUT_ON,
    });
  });

  it("refuses a stale passkey, a payout from elsewhere and a future day; nothing changes", async () => {
    const path = `/payouts/batches/${batch.id}/paid`;
    await setAssurance(db, staff.email, "passkey", "11 minutes");
    expect((await call("POST", path, { paidOn: TODAY, payoutIds: [] })).statusCode).toBe(403);
    await setAssurance(db, staff.email, "passkey", "1 minute");
    const foreign = await call("POST", path, {
      paidOn: TODAY,
      payoutIds: ["00000000-0000-4000-8000-000000000000"],
    });
    expect(foreign.statusCode).toBe(422);
    expect(foreign.json()).toMatchObject({ code: "invalid_payout_selection" });
    const future = await call("POST", path, { paidOn: "2999-01-01", payoutIds: [] });
    expect(future.statusCode).toBe(422);
    expect(future.json()).toMatchObject({ code: "invalid_paid_on" });
    expect((await payouts()).pendingBatch?.id).toBe(batch.id);
  });

  it("pays the confirmed payouts, releases the rest, emails the paid hosts and logs it", async () => {
    const payoutA = batch.payouts.find((payout) => payout.workspaceId === hosts.a.workspaceId)!;
    const others = batch.payouts.filter((payout) => payout.workspaceId !== hosts.e.workspaceId);
    const response = await call("POST", `/payouts/batches/${batch.id}/paid`, {
      paidOn: TODAY,
      payoutIds: others.map((payout) => payout.id),
    });
    expect(response.statusCode, response.body).toBe(200);
    const closed = response.json<AdminPayoutBatch>();
    expect(closed.status).toBe("closed");
    expect(closed.closedAt).toBeTruthy();
    expect(closed.payouts.find((payout) => payout.id === payoutA.id)).toMatchObject({
      name: "Anfitriona A Georgetown",
      status: "paid",
      paidOn: TODAY,
    });
    expect(
      closed.payouts.find((payout) => payout.workspaceId === hosts.e.workspaceId)?.status,
    ).toBe("released");

    const mail = await queuedEmails("payout.paid", hosts.a.email);
    expect(mail).toHaveLength(1);
    expect(mail[0]).toContain("SINPE Móvil ···· 5634");
    expect(await queuedEmails("payout.paid", hosts.e.email)).toHaveLength(0);
    expect(await adminRecords("payout.paid", batch.id)).toEqual([
      expect.objectContaining({
        status: "closed",
        paidOn: TODAY,
        released: 1,
        payouts: expect.arrayContaining([
          { id: payoutA.id, amountCrc: 9_400, status: "paid" },
          expect.objectContaining({ amountCrc: 5_500, status: "released" }),
        ]),
      }),
    ]);
    const earnings = await earningsOf(hosts.a);
    expect(earnings.rows[0]).toMatchObject({ status: "paid", paidOn: TODAY });
    expect(earnings.tiles.paidThisYearCrc).toBe(9_400);

    const twice = await call("POST", `/payouts/batches/${batch.id}/paid`, {
      paidOn: TODAY,
      payoutIds: [],
    });
    expect(twice.statusCode).toBe(409);
    expect(twice.json()).toMatchObject({ code: "batch_not_pending" });
  });

  it("puts a released share in the next batch and never a paid one", async () => {
    const body = await payouts();
    expect(body.pendingBatch).toBeNull();
    expect(lineOf(body, hosts.a)).toBeUndefined();
    expect(lineOf(body, hosts.e)).toMatchObject({ status: "ready", amountCrc: 5_500 });

    const exported = await call("POST", "/payouts/export");
    expect(exported.statusCode, exported.body).toBe(200);
    const next = (await payouts()).pendingBatch!;
    expect(next.id).not.toBe(batch.id);
    const workspaces = next.payouts.map((payout) => payout.workspaceId);
    expect(workspaces).toContain(hosts.e.workspaceId);
    expect(workspaces).not.toContain(hosts.a.workspaceId);
    const { rows } = await db.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM payout_line pl
       JOIN host_earning he ON he.id = pl.host_earning_id WHERE he.purchase_id = $1`,
      [hosts.a.purchaseId],
    );
    expect(rows[0]!.count).toBe(1);
    const payoutE = next.payouts.find((payout) => payout.workspaceId === hosts.e.workspaceId)!;
    const reference = payoutReference(PAYOUT_ON, payoutE.id);
    expect(payoutE.detailsChanged).toBe(false);
    expect(csvRows(exported.body).map((row) => row.at(-1))).toContain(reference);

    // Details saved after the freeze are never paid by the list: a download leaves the payout
    // out and A6 flags it, still showing the frozen hint (review S2).
    await saveDetails(hosts.e, SINPE);
    const changed = await call("POST", "/payouts/export");
    expect(changed.statusCode, changed.body).toBe(200);
    expect(csvRows(changed.body).map((row) => row.at(-1))).not.toContain(reference);
    expect(changed.body).not.toContain("88885634");
    const flagged = (await payouts()).pendingBatch!.payouts.find(
      (payout) => payout.id === payoutE.id,
    );
    expect(flagged).toMatchObject({ detailsChanged: true, hint: "IBAN ···· 4066" });
    expect((await adminRecords("payout.exported", next.id)).at(-1)).toMatchObject({ leftOut: 1 });

    // A host deleted after the freeze (FR-041) is left out too, never a row without an account.
    await db.query("UPDATE payout SET workspace_id = NULL WHERE id = $1", [payoutE.id]);
    const gone = await call("POST", "/payouts/export");
    expect(csvRows(gone.body).map((row) => row.at(-1))).not.toContain(reference);
    expect(csvRows(gone.body).every((row) => row.every((cell) => cell !== ""))).toBe(true);
    expect(
      (await payouts()).pendingBatch!.payouts.find((payout) => payout.id === payoutE.id),
    ).toMatchObject({ workspaceId: null, name: "", detailsChanged: true });

    // Leave no pending batch for other files: pay everything in it (the first list paid E). A
    // host that is gone gets no email.
    // Two staff confirming at once: one closes the batch, the other is told it is closed
    // (review S7).
    const paying = { paidOn: TODAY, payoutIds: next.payouts.map((payout) => payout.id) };
    const both = await Promise.all([
      call("POST", `/payouts/batches/${next.id}/paid`, paying),
      call("POST", `/payouts/batches/${next.id}/paid`, paying),
    ]);
    expect(both.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    expect(await adminRecords("payout.paid", next.id)).toHaveLength(1);
    expect(await queuedEmails("payout.paid", hosts.e.email)).toHaveLength(0);
  });

  it("answers 409 when nobody is ready", async () => {
    const response = await call("POST", "/payouts/export");
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: "no_ready_payouts" });
  });
});

describe("who reaches A6 (US5 acceptance 7, contracts role matrix)", () => {
  it("answers not found to everyone but staff, and 401 when signed out", async () => {
    const businessOwner = uniqueEmail("dueno-pagos");
    await db.query(
      `INSERT INTO business_access (business_id, email, role) VALUES ($1, $2, 'owner')`,
      [paidBusiness, businessOwner],
    );
    const unconfirmed = await staffAccount(ctx, db, { passkey: false });
    for (const cookie of [hosts.a.cookie, await signIn(ctx, businessOwner)]) {
      expect((await call("GET", "/payouts", undefined, cookie)).statusCode).toBe(404);
      expect((await call("POST", "/payouts/export", undefined, cookie)).statusCode).toBe(404);
      expect(
        (
          await call(
            "POST",
            "/payouts/request-details",
            { workspaceId: hosts.c.workspaceId },
            cookie,
          )
        ).statusCode,
      ).toBe(404);
    }
    expect((await call("GET", "/payouts", undefined, unconfirmed.cookie)).statusCode).not.toBe(200);
    expect((await call("GET", "/payouts", undefined, "")).statusCode).toBe(401);
  });
});
