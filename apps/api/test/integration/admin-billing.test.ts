import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { AccountDetail, AccountList, BillingStart } from "@guidesk/contracts";
import { costaRicaDate, earliestBillingMonth } from "@guidesk/domain";
import { adminCall, setAssurance, staffAccount } from "./admin-helpers.js";
import { saveCard } from "./billing-helpers.js";
import { systemQuery } from "./helpers.js";
import { seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Card billing as staff see it (spec 034b US5; FR-018, FR-023, AC-SEC-002, AC-SEC-005): each
 * account's card state and charges, «Reintentar» and «Condonar» with a passkey and a note, and the
 * month charging starts. Fictional accounts only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff: Awaited<ReturnType<typeof staffAccount>>;
const tag = `cobro${Date.now().toString(36)}`;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = await staffAccount(ctx, db, { passkey: true });
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

const call = (method: "GET" | "POST" | "PUT", url: string, payload?: unknown) =>
  adminCall(ctx, staff.cookie, method, url, payload);

async function anUnpaid(
  team: TeamWorkspace,
  month: string,
  result: "declined" | "no_card",
  status: "declined" | "failed" | "sent" = "failed",
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO plan_charge (workspace_id, month, currency, total_cents, status, first_attempt_on,
       next_attempt_on, failed_on)
     VALUES ($1, $2, 'USD', 823, $3, $4, $5, $6) RETURNING id`,
    [
      team.workspaceId,
      month,
      status,
      `${month}-01`,
      status === "declined" ? "2031-01-04" : null,
      status === "failed" ? "2026-01-08" : null,
    ],
  );
  const id = rows[0]!.id;
  await db.query(
    `INSERT INTO plan_charge_attempt (charge_id, number, cause, order_number, result,
       previous_status, confirmed_at)
     VALUES ($1, 1, 'scheduled', $2, $3, 'scheduled', now())`,
    [id, result === "declined" ? `GD-TEST-${id}` : null, result],
  );
  return id;
}

async function records(targetId: string) {
  const { rows } = await db.query<{ action: string; staff_user_id: string; after: unknown }>(
    `SELECT action, staff_user_id, after FROM admin_action WHERE target_id = $1 ORDER BY created_at`,
    [targetId],
  );
  return rows;
}

const detail = async (team: TeamWorkspace) =>
  (await call("GET", `/accounts/${team.workspaceId}`)).json<AccountDetail>();

describe("accounts with an unpaid month", () => {
  it("shows the card, the charges and their state, never a token, and filters «Tarjeta falló»", async () => {
    const failed = await seedTeam(ctx, db, `${tag}-fallo`);
    const none = await seedTeam(ctx, db, `${tag}-sin`);
    const fine = await seedTeam(ctx, db, `${tag}-bien`);
    await saveCard(ctx, failed, "declined");
    const chargeId = await anUnpaid(failed, "2026-01", "declined");
    await anUnpaid(none, "2026-01", "no_card");

    const account = await detail(failed);
    expect(account).toMatchObject({
      status: "card_failed",
      replies: { limit: 50 },
      billing: {
        card: { brand: "Mastercard", last4: "0002" },
        charges: [
          {
            id: chargeId,
            month: "2026-01",
            totalCents: 823,
            state: "failed",
            reason: "card",
            attempts: 1,
            nextAttemptOn: null,
            reference: null,
          },
        ],
      },
    });
    expect(JSON.stringify(account)).not.toMatch(/sim_declined|token|ciphertext/i);
    expect(await detail(none)).toMatchObject({
      status: "no_card",
      billing: { card: null, charges: [{ reason: "no_card" }] },
    });
    expect(await detail(fine)).toMatchObject({
      status: "ok",
      billing: { card: null, charges: [] },
    });

    const listed = (await call("GET", `/accounts?q=${tag}&status=card_failed`)).json<AccountList>();
    expect(listed.items.map((item) => [item.workspaceId, item.status])).toEqual([
      [failed.workspaceId, "card_failed"],
    ]);
    expect(listed.totals.accounts).toBe(1);
    // Spec 039: the chips count the search's matches whatever filter is chosen.
    expect(listed.counts).toEqual({ all: 3, cardFailed: 1, atCap: 0 });
    const all = (await call("GET", `/accounts?q=${tag}`)).json<AccountList>();
    expect(all.counts).toEqual(listed.counts);
    expect((await call("GET", "/accounts?status=ok")).statusCode).toBe(422);
  });
});

describe("«Reintentar» and «Condonar»", () => {
  it("queue a try or close the month, with the note in the admin log", async () => {
    const team = await seedTeam(ctx, db, `${tag}-accion`);
    const chargeId = await anUnpaid(team, "2026-02", "declined");
    const path = `/accounts/${team.workspaceId}/charges/${chargeId}`;
    const retried = await call("POST", `${path}/retry`, { note: "La persona avisó que pagó" });
    expect(retried.statusCode, retried.body).toBe(200);
    const { rows: jobs } = await db.query<{ data: unknown; singleton_key: string }>(
      `SELECT data, singleton_key FROM pgboss.job
        WHERE name = 'billing.charge' AND data->>'chargeId' = $1`,
      [chargeId],
    );
    expect(jobs).toEqual([
      { data: { chargeId, cause: "staff" }, singleton_key: `${chargeId}:staff` },
    ]);

    const waived = await call("POST", `${path}/waive`, { note: "Error nuestro" });
    expect(waived.statusCode, waived.body).toBe(200);
    expect(waived.json<AccountDetail>()).toMatchObject({
      status: "ok",
      billing: { charges: [{ state: "waived", nextAttemptOn: null }] },
    });
    expect(await records(chargeId)).toEqual([
      {
        action: "charge.retried",
        staff_user_id: staff.userId,
        after: { state: "failed", note: "La persona avisó que pagó" },
      },
      {
        action: "charge.waived",
        staff_user_id: staff.userId,
        after: { state: "waived", note: "Error nuestro" },
      },
    ]);
    const { rows } = await db.query(
      `SELECT actor_user_id, metadata FROM security_event
        WHERE type = 'billing.charge_changed' AND target_id = $1`,
      [chargeId],
    );
    expect(rows).toEqual([
      {
        actor_user_id: staff.userId,
        metadata: { month: "2026-02", to: "waived", cause: "staff" },
      },
    ]);
    // The owner's plan page has nothing unpaid.
    const plan = await wsApi(ctx, team.owner, "GET", team.workspaceId, "/plan");
    expect(plan.json()).toMatchObject({ billing: { open: [] }, aiReplies: { source: "plan" } });
    for (const action of ["retry", "waive"]) {
      const closed = await call("POST", `${path}/${action}`, { note: "Otra vez" });
      expect(closed.statusCode).toBe(409);
      expect(closed.json()).toMatchObject({ code: "charge_not_open" });
    }
  });

  it("refuse a charge that waits for its answer, another account's, and an empty note", async () => {
    const team = await seedTeam(ctx, db, `${tag}-espera`);
    const other = await seedTeam(ctx, db, `${tag}-otra`);
    const chargeId = await anUnpaid(team, "2026-03", "declined", "sent");
    const post = (id: string, note: string) =>
      call("POST", `/accounts/${id}/charges/${chargeId}/waive`, { note });
    expect((await post(team.workspaceId, "Nota")).json()).toMatchObject({
      code: "charge_not_open",
    });
    expect((await post(other.workspaceId, "Nota")).statusCode).toBe(404);
    expect((await post(team.workspaceId, " ")).statusCode).toBe(422);
    expect(await records(chargeId)).toEqual([]);
  });
});

describe("«Empezar a cobrar desde»", () => {
  it("takes a month at least 30 days away, changes it, and clears it", async () => {
    const earliest = earliestBillingMonth(costaRicaDate(new Date()));
    expect((await call("GET", "/billing-start")).json<BillingStart>()).toMatchObject({
      firstMonth: null,
      earliestMonth: earliest,
    });
    const soon = await call("PUT", "/billing-start", {
      firstMonth: costaRicaDate(new Date()).slice(0, 7),
      note: "Ya",
    });
    expect(soon.statusCode).toBe(422);
    expect(soon.json()).toMatchObject({ code: "month_too_soon" });
    const set = await call("PUT", "/billing-start", {
      firstMonth: earliest,
      note: "Fin del piloto",
    });
    expect(set.statusCode, set.body).toBe(200);
    expect(set.json()).toMatchObject({ firstMonth: earliest, setAt: expect.any(String) });
    const team = await seedTeam(ctx, db, `${tag}-inicio`);
    const plan = await wsApi(ctx, team.owner, "GET", team.workspaceId, "/plan");
    expect(plan.json()).toMatchObject({ billing: { firstMonth: earliest } });

    const cleared = await call("PUT", "/billing-start", { firstMonth: null, note: "Esperamos" });
    expect(cleared.json()).toMatchObject({ firstMonth: null });
    expect((await records("billing_first_month")).map((row) => row.after)).toEqual([
      { firstMonth: earliest, note: "Fin del piloto" },
      { firstMonth: null, note: "Esperamos" },
    ]);
  });
});

it("needs staff and a passkey from the last 10 minutes for every change", async () => {
  const team = await seedTeam(ctx, db, `${tag}-acceso`);
  const chargeId = await anUnpaid(team, "2026-04", "declined");
  const late = await staffAccount(ctx, db, { passkey: true });
  await setAssurance(db, late.email, "passkey", "11 minutes");
  const writes: ["POST" | "PUT", string, object][] = [
    ["POST", `/accounts/${team.workspaceId}/charges/${chargeId}/retry`, { note: "Nota" }],
    ["POST", `/accounts/${team.workspaceId}/charges/${chargeId}/waive`, { note: "Nota" }],
    ["PUT", "/billing-start", { firstMonth: null, note: "Nota" }],
  ];
  for (const [method, url, body] of writes) {
    const stale = await adminCall(ctx, late.cookie, method, url, body);
    expect(stale.json(), url).toMatchObject({ code: "step_up_required" });
    expect((await adminCall(ctx, team.owner.cookie, method, url, body)).statusCode, url).toBe(404);
  }
  expect((await adminCall(ctx, team.owner.cookie, "GET", "/billing-start")).statusCode).toBe(404);
  expect(await records(chargeId)).toEqual([]);
});
