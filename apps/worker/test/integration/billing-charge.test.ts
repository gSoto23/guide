import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb, type DbHandle } from "@guidesk/db";
import type { OrderStatus, PaymentPort } from "@guidesk/integrations";
import { PaymentGatewayError } from "@guidesk/integrations";
import { billingWorld, FIRST_MONTH, type Account } from "./billing-helpers.js";

/**
 * The plans' monthly charge (spec 034b US3; FR-011 to FR-018, AC-SEC-003): one charge per account and
 * month for the days used, paid only when the gateway confirms it, and one receipt. Fixed clock in
 * 2031, simulated gateway, fictional data.
 */
let handle: DbHandle;
let world: ReturnType<typeof billingWorld>;

/** 08:25 and 00:25 in Costa Rica on the 1st of April. */
const MORNING = "2031-04-01T14:25:00Z";
const MIDNIGHT = "2031-04-01T06:25:00Z";

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 6 });
  world = billingWorld(handle);
  await world.start();
});

afterAll(() => handle.pool.end());

/** One Pro house all March and one Business house from the 22nd: USD 8.23. */
async function example(card: "approved" | "declined" | "no_answer" | null = "approved") {
  const account = await world.account();
  await world.house(account, "Casa Colibrí", [{ day: "2031-02-10", plan: "pro" }]);
  await world.house(account, "Villa Ceiba", [{ day: "2031-03-22", plan: "business" }]);
  if (card) await world.card(account, card);
  return account;
}

async function onlyCharge(account: Account) {
  const charges = await world.charges(account);
  expect(charges).toHaveLength(1);
  return charges[0]!;
}

/** A gateway that answers with `status` for every order. */
const answering = (status: OrderStatus): PaymentPort => ({
  ...world.gatewayAt(new Date()),
  provider: "simulated",
  chargeCard: async () => undefined,
  deleteCard: async () => undefined,
  orderStatus: async () => status,
});

describe("the 1st of the month", () => {
  it("charges the days used once, from 8 in the morning, and sends one receipt", async () => {
    const account = await example();
    const night = await world.tick(MIDNIGHT);
    const charge = await onlyCharge(account);
    expect(charge).toMatchObject({ month: "2031-03", total_cents: 823, status: "scheduled" });
    expect(night.jobs).not.toContain(charge.id);
    expect(await world.charge(MIDNIGHT, { chargeId: charge.id })).toBe("nothing_to_do");

    expect((await world.tick(MORNING)).jobs).toContain(charge.id);
    expect(await world.charge(MORNING, { chargeId: charge.id })).toBe("paid");
    const order = `GD-203103-${charge.id.slice(-12).toUpperCase()}-1`;
    expect(await onlyCharge(account)).toMatchObject({
      status: "paid",
      resolved_on: "2031-04-01",
      receipt_reference: `SIM-${order}`,
      card_last4: "4242",
    });
    expect(await world.attempts(charge.id)).toEqual([
      { number: 1, cause: "scheduled", result: "paid", order_number: order },
    ]);
    expect(await world.moves(charge.id)).toEqual(["sent:scheduled", "paid:scheduled"]);
    expect(await world.store.find(order)).toMatchObject({ amountCents: 823, currency: "USD" });

    // Nothing more happens with another run, and the owner has one receipt.
    expect((await world.tick("2031-04-01T15:25:00Z")).jobs).not.toContain(charge.id);
    expect(await world.charge("2031-04-01T15:25:00Z", { chargeId: charge.id })).toBe(
      "nothing_to_do",
    );
    const mail = world.mail(account);
    expect(mail.map((email) => email.template)).toEqual(["billing.receipt"]);
    for (const text of [
      "Casa Colibrí: Pro, 31 días, USD\u00a05",
      "Villa Ceiba: Business, 10 días, USD\u00a03,23",
      "Total: USD\u00a08,23, cobrado a tu tarjeta Visa terminada en 4242.",
      `Recibo simulado SIM-${order}`,
    ]) {
      expect(mail[0]!.text).toContain(text);
    }
  });

  it("charges nothing to Free houses, prices of 0, a demo account or a month before the start", async () => {
    const free = await world.account();
    await world.house(free, "Casa Libre", [{ day: "2031-01-05", plan: "free" }]);
    const zero = await world.account();
    await world.house(zero, "Casa Piloto", [{ day: "2031-01-05", plan: "pro" }]);
    await handle.db
      .execute(sql`INSERT INTO workspace_price_change (workspace_id, effective_on, pro_cents)
      VALUES (${zero.id}, '2031-01-05', 0)
      ON CONFLICT (workspace_id, effective_on) DO UPDATE SET pro_cents = 0`);
    const demo = await world.account({ demo: true });
    await world.house(demo, "Casa Demo", [{ day: "2031-01-05", plan: "pro" }]);
    const early = await world.account();
    await world.house(early, "Casa Antes", [
      { day: "2030-12-01", plan: "pro" },
      { day: "2030-12-31", plan: "pro", active: false },
    ]);
    await world.tick(MORNING);
    // January is the first month: the 1st of January charges nothing for December.
    expect(FIRST_MONTH).toBe("2031-01");
    await world.tick("2031-01-01T14:25:00Z");
    for (const account of [free, zero, demo, early]) {
      expect(await world.charges(account)).toEqual([]);
    }
  });

  it("makes one charge, one order and one receipt when two runs coincide", async () => {
    const account = await example();
    await Promise.all([world.tick(MORNING), world.tick(MORNING)]);
    const charge = await onlyCharge(account);
    await Promise.all([1, 2, 3].map(() => world.charge(MORNING, { chargeId: charge.id })));
    await world.charge("2031-04-01T15:25:00Z", { chargeId: charge.id });
    expect(await world.attempts(charge.id)).toHaveLength(1);
    expect((await onlyCharge(account)).status).toBe("paid");
    expect(world.mail(account)).toHaveLength(1);
  });

  it("keeps a purged house's days, without its name", async () => {
    const account = await world.account();
    const houseId = await world.house(account, "Casa Vendida", [
      { day: "2031-03-01", plan: "pro" },
    ]);
    await handle.db.execute(sql`DELETE FROM property WHERE id = ${houseId}`);
    await handle.db.execute(sql`INSERT INTO property_plan_change
      (property_id, workspace_id, day, plan, active_after)
      VALUES (${houseId}, ${account.id}, '2031-03-03', 'pro', false)
      ON CONFLICT (property_id, day) DO NOTHING`);
    await world.card(account, "approved");
    await world.tick(MORNING);
    const charge = await onlyCharge(account);
    // 3 days of 31 at USD 5: 48 cents.
    expect(charge.total_cents).toBe(48);
    await world.charge(MORNING, { chargeId: charge.id });
    expect(world.mail(account)[0]!.text).toContain(
      "Una casa eliminada: Pro, 3 días, USD\u00a00,48",
    );
  });
});

describe("a gateway that does not answer", () => {
  it("asks about the same order until it answers, and never sends another", async () => {
    const account = await example("no_answer");
    await world.tick(MORNING);
    const charge = await onlyCharge(account);
    expect(await world.charge(MORNING, { chargeId: charge.id })).toBe("waiting");
    expect((await onlyCharge(account)).status).toBe("sent");
    expect(world.mail(account)).toEqual([]);
    // Queued again at night too: only new charges wait for the morning.
    expect((await world.tick("2031-04-02T06:25:00Z")).jobs).toContain(charge.id);
    expect(await world.charge("2031-04-01T14:50:00Z", { chargeId: charge.id })).toBe("waiting");
    expect(await world.charge("2031-04-01T15:25:00Z", { chargeId: charge.id })).toBe("paid");
    expect(await world.attempts(charge.id)).toHaveLength(1);
    expect(world.mail(account)).toHaveLength(1);
  });

  it("sends the same order again when it never arrived, after 15 minutes", async () => {
    const account = await example();
    await world.tick(MORNING);
    const charge = await onlyCharge(account);
    const down: PaymentPort = {
      ...answering({ status: "not_found" }),
      chargeCard: async () => {
        throw new PaymentGatewayError("chargeCard", "down");
      },
    };
    expect(await world.charge(MORNING, { chargeId: charge.id }, down)).toBe("waiting");
    expect(await world.charge("2031-04-01T14:35:00Z", { chargeId: charge.id })).toBe("waiting");
    const [attempt] = await world.attempts(charge.id);
    expect(await world.store.find(attempt!.order_number!)).toBeNull();
    expect(await world.charge("2031-04-01T15:25:00Z", { chargeId: charge.id })).toBe("paid");
    expect(await world.attempts(charge.id)).toEqual([{ ...attempt, result: "paid" }]);
  });

  it("alerts once a day when an order has no answer for a day", async () => {
    const account = await example();
    await world.tick(MORNING);
    const charge = await onlyCharge(account);
    const silent = answering({ status: "unknown" });
    world.alerts.length = 0;
    await world.charge(MORNING, { chargeId: charge.id }, silent);
    await world.charge("2031-04-02T13:25:00Z", { chargeId: charge.id }, silent);
    expect(world.alerts).toEqual([]);
    await world.charge("2031-04-02T14:25:00Z", { chargeId: charge.id }, silent);
    await world.charge("2031-04-02T15:25:00Z", { chargeId: charge.id }, silent);
    expect(world.alerts).toEqual(["billing_charge_unanswered"]);
  });
});

describe("what counts as paid (FR-015)", () => {
  it("never takes another amount or currency as paid, and alerts", async () => {
    const account = await example();
    await world.tick(MORNING);
    const charge = await onlyCharge(account);
    world.alerts.length = 0;
    for (const answer of [
      { amountCents: 822, currency: "USD" },
      { amountCents: 823, currency: "CRC" },
    ]) {
      const wrong = answering({ status: "paid", reference: "X", ...answer });
      expect(await world.charge(MORNING, { chargeId: charge.id }, wrong)).toBe("mismatch");
    }
    expect(world.alerts).toEqual(["billing_amount_mismatch", "billing_amount_mismatch"]);
    expect((await onlyCharge(account)).status).toBe("sent");
    expect(world.mail(account)).toEqual([]);
  });

  it("takes a late confirmation of a declined order, and sends no other", async () => {
    const account = await example();
    await world.tick(MORNING);
    const charge = await onlyCharge(account);
    const declined = answering({ status: "declined", code: "05" });
    expect(await world.charge(MORNING, { chargeId: charge.id }, declined)).toBe("declined");
    const late = answering({
      status: "paid",
      reference: "LATE",
      amountCents: 823,
      currency: "USD",
    });
    expect(await world.charge("2031-04-04T14:25:00Z", { chargeId: charge.id }, late)).toBe("paid");
    expect(await world.attempts(charge.id)).toMatchObject([{ number: 1, result: "paid" }]);
    expect((await onlyCharge(account)).status).toBe("paid");
    expect(world.mail(account).map((email) => email.template)).toEqual([
      "billing.declined",
      "billing.receipt",
    ]);
  });

  it("sends no other order when a declined one was paid with another amount", async () => {
    const account = await example();
    await world.tick(MORNING);
    const charge = await onlyCharge(account);
    const declined = answering({ status: "declined", code: "05" });
    expect(await world.charge(MORNING, { chargeId: charge.id }, declined)).toBe("declined");
    world.alerts.length = 0;
    const sent: string[] = [];
    const late: PaymentPort = {
      ...answering({ status: "paid", reference: "LATE", amountCents: 822, currency: "USD" }),
      chargeCard: async (order) => {
        sent.push(order.orderNumber);
      },
    };
    const retryDay = "2031-04-04T14:25:00Z";
    expect(await world.charge(retryDay, { chargeId: charge.id }, late)).toBe("mismatch");
    expect(sent).toEqual([]);
    expect(world.alerts).toEqual(["billing_amount_mismatch"]);
    expect(await world.attempts(charge.id)).toHaveLength(1);
    expect((await onlyCharge(account)).status).toBe("declined");
  });
});

describe("removed cards", () => {
  const tokens = async (account: Account) => {
    const { rows } = await handle.db.execute<{ held: boolean; removed_reason: string | null }>(sql`
      SELECT token_ciphertext IS NOT NULL AS held, removed_reason FROM plan_card
       WHERE workspace_id = ${account.id} ORDER BY created_at, id`);
    return rows;
  };

  it("are deleted at the gateway, and kept for the next hour when that fails", async () => {
    const account = await world.account();
    await world.card(account, "approved");
    await world.card(account, "declined");
    const failing: PaymentPort = {
      ...answering({ status: "unknown" }),
      deleteCard: async () => {
        throw new PaymentGatewayError("deleteCard", "down");
      },
    };
    expect((await world.tick(MIDNIGHT, failing)).cardsFailed).toBeGreaterThan(0);
    expect((await tokens(account)).filter((card) => card.held)).toHaveLength(2);
    await world.tick(MIDNIGHT);
    expect(await tokens(account)).toEqual([
      { held: false, removed_reason: "replaced" },
      { held: true, removed_reason: null },
    ]);
  });

  it("include an account's card once its 30 days are over, so it can be purged", async () => {
    const account = await world.account();
    await world.card(account, "approved");
    await handle.db.execute(sql`UPDATE workspace SET status = 'pending_deletion',
      purge_after = now() - interval '1 day'
      WHERE id = ${account.id}`);
    const left = async () =>
      (await handle.db.execute(sql`SELECT 1 FROM workspace WHERE id = ${account.id}`)).rows.length;
    await handle.db.execute(sql`SELECT * FROM purge_due_workspaces()`);
    expect(await left()).toBe(1);
    await world.tick(MIDNIGHT);
    expect(await tokens(account)).toEqual([{ held: false, removed_reason: "deleted" }]);
    await handle.db.execute(sql`SELECT * FROM purge_due_workspaces()`);
    expect(await left()).toBe(0);
  });
});

describe("when charging starts (FR-018)", () => {
  it("tells each owner who will pay once, and the ones who get a paid house later", async () => {
    const pays = await world.account();
    await world.house(pays, "Casa Colibrí", [{ day: "2031-01-01", plan: "pro" }]);
    const later = await world.account({ language: "en" });
    const free = await world.account();
    await world.house(free, "Casa Libre", [{ day: "2031-01-01", plan: "free" }]);
    const demo = await world.account({ demo: true });
    await world.house(demo, "Casa Demo", [{ day: "2031-01-01", plan: "pro" }]);
    const pilot = await world.account();
    await world.house(pilot, "Casa Piloto", [{ day: "2031-01-01", plan: "pro" }]);
    await handle.db.execute(sql`UPDATE workspace SET pro_price_cents = 0 WHERE id = ${pilot.id}`);

    await world.tick("2030-11-20T14:25:00Z");
    await world.tick("2030-11-20T15:25:00Z");
    expect(world.mail(pays).map((email) => email.template)).toEqual(["billing.notice"]);
    for (const text of [
      "COBRAMOS DESDE EL 1 DE ENERO DE 2031",
      "un mes completo cuesta USD\u00a05",
      "El primer cobro es el 1 de febrero de 2031",
      "Agrega una tarjeta antes de esa fecha.",
    ]) {
      expect(world.mail(pays)[0]!.text).toContain(text);
    }
    for (const account of [later, free, demo, pilot]) expect(world.mail(account)).toEqual([]);

    await world.house(later, "Casa Nueva", [{ day: "2030-11-25", plan: "business" }]);
    await world.card(later, "approved");
    await handle.db.execute(
      sql`UPDATE workspace SET pro_price_cents = NULL WHERE id = ${pilot.id}`,
    );
    await world.tick("2030-11-26T14:25:00Z");
    expect(world.mail(later)[0]!.text).toContain("We charge the card you saved.");
    expect(world.mail(pilot)).toHaveLength(1);
    expect(world.mail(pays)).toHaveLength(1);
    // Once the month began, nobody is told any more.
    const late = await world.account();
    await world.house(late, "Casa Tarde", [{ day: "2031-01-03", plan: "pro" }]);
    await world.tick("2031-01-03T14:25:00Z");
    expect(world.mail(late)).toEqual([]);
  });
});
