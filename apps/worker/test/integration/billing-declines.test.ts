import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { sql } from "drizzle-orm";
import {
  accountMonthBill,
  createDb,
  replyLimit,
  workspaceLimitInputs,
  type DbHandle,
} from "@guidesk/db";
import { billingWorld, type Account } from "./billing-helpers.js";

/**
 * A month that could not be charged (spec 034b US4; FR-019 to FR-022, B2, B3): three tries, three
 * emails, then 50 replies and no new billed days until it is paid. Fixed clock in 2031, simulated
 * gateway, fictional data.
 */
let handle: DbHandle;
let world: ReturnType<typeof billingWorld>;

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 6 });
  world = billingWorld(handle);
  await world.start();
});

afterAll(() => handle.pool.end());

const at = (day: string, hour = "14") => `${day}T${hour}:25:00Z`;

async function unpaid(card: "declined" | "no_answer" | null) {
  const account = await world.account();
  await world.house(account, "Casa Colibrí", [{ day: "2031-03-01", plan: "business" }]);
  if (card) await world.card(account, card);
  await world.tick(at("2031-04-01"));
  return { account, chargeId: (await world.charges(account))[0]!.id };
}

const state = async (account: Account) => {
  const { status, next_attempt_on, failed_on } = (await world.charges(account))[0]!;
  return { status, next: next_attempt_on, failed: failed_on };
};

const cap = async (account: Account) =>
  replyLimit((await workspaceLimitInputs(handle.db, account.id))!);

describe("a declined card", () => {
  it("is tried on days 1, 4 and 8, each with an email; then 50 replies until a new card pays", async () => {
    const { account, chargeId } = await unpaid("declined");
    expect((await cap(account)).limit).toBe(200);
    expect(await world.charge(at("2031-04-01"), { chargeId })).toBe("declined");
    expect(await state(account)).toEqual({ status: "declined", next: "2031-04-04", failed: null });
    // No other automatic try.
    for (const day of ["2031-04-01", "2031-04-03"]) {
      expect((await world.tick(at(day, "20"))).jobs).not.toContain(chargeId);
      expect(await world.charge(at(day, "20"), { chargeId })).toBe("nothing_to_do");
    }
    expect((await world.tick(at("2031-04-04"))).jobs).toContain(chargeId);
    await world.charge(at("2031-04-04"), { chargeId });
    expect(await state(account)).toEqual({ status: "declined", next: "2031-04-08", failed: null });
    expect((await cap(account)).limit).toBe(200);
    await world.charge(at("2031-04-08"), { chargeId });
    expect(await state(account)).toEqual({ status: "failed", next: null, failed: "2031-04-08" });
    expect((await world.attempts(chargeId)).map((attempt) => attempt.cause)).toEqual([
      "scheduled",
      "retry",
      "retry",
    ]);
    const mail = world.mail(account);
    expect(mail.map((email) => email.template)).toEqual(Array(3).fill("billing.declined"));
    expect(mail[0]!.text).toContain("otra vez el 4 de abril de 2031");
    expect(mail[1]!.text).toContain("otra vez el 8 de abril de 2031");
    expect(mail[2]!.text).toContain("No lo intentaremos más por nuestra cuenta");

    // 50 replies, even over a custom cap (FR-020).
    await handle.db.execute(
      sql`UPDATE workspace SET ai_reply_monthly_limit = 900 WHERE id = ${account.id}`,
    );
    expect(await cap(account)).toMatchObject({ limit: 50, source: "payment_failed" });
    expect((await world.tick(at("2031-04-12"))).jobs).not.toContain(chargeId);

    await world.card(account, "approved");
    expect((await world.tick(at("2031-04-18", "06"))).jobs).toContain(chargeId);
    expect(await world.charge(at("2031-04-18", "06"), { chargeId })).toBe("paid");
    expect((await world.attempts(chargeId)).at(-1)).toMatchObject({ cause: "new_card" });
    expect(await cap(account)).toMatchObject({ limit: 900, source: "custom" });
    // From the 8th to the 17th nothing was billed: 20 of April's 30 days at USD 10.
    expect((await accountMonthBill(handle.db, account.id, "2031-04")).totalCents).toBe(667);
  });

  it("with no card follows the same path, without calling the gateway (B2)", async () => {
    const { account, chargeId } = await unpaid(null);
    expect(await world.charge(at("2031-04-01"), { chargeId })).toBe("no_card");
    expect(await world.attempts(chargeId)).toEqual([
      { number: 1, cause: "scheduled", result: "no_card", order_number: null },
    ]);
    expect(world.mail(account)[0]!.text).toContain("No hay una tarjeta para cobrar USD\u00a010");
    await world.charge(at("2031-04-04"), { chargeId });
    await world.charge(at("2031-04-08"), { chargeId });
    expect(await state(account)).toEqual({ status: "failed", next: null, failed: "2031-04-08" });
    expect(await world.moves(chargeId)).toEqual([
      "declined:scheduled",
      "declined:retry",
      "failed:retry",
    ]);
  });

  it("tries a new card at once, and a decline leaves the dates as they were", async () => {
    const { account, chargeId } = await unpaid("declined");
    await world.charge(at("2031-04-01"), { chargeId });
    await world.card(account, "declined");
    expect(await world.charge(at("2031-04-02"), { chargeId })).toBe("declined");
    expect(await state(account)).toEqual({ status: "declined", next: "2031-04-04", failed: null });
    // The same card is not tried again before the 4th.
    expect((await world.tick(at("2031-04-02", "20"))).jobs).not.toContain(chargeId);
    await world.charge(at("2031-04-04"), { chargeId });
    await world.charge(at("2031-04-08"), { chargeId });
    expect((await world.attempts(chargeId)).map((attempt) => attempt.cause)).toEqual([
      "scheduled",
      "new_card",
      "retry",
      "retry",
    ]);
    expect((await state(account)).status).toBe("failed");
  });

  it("tries a card saved while the first one waited for its answer", async () => {
    const { account, chargeId } = await unpaid("no_answer");
    const silent = world.gatewayAt(new Date(at("2031-04-01")));
    expect(await world.charge(at("2031-04-01"), { chargeId }, silent)).toBe("waiting");
    await world.card(account, "approved");
    const [first] = await world.attempts(chargeId);
    const declining = {
      ...silent,
      provider: "simulated" as const,
      orderStatus: async (order: string) =>
        order === first!.order_number
          ? { status: "declined" as const, code: "51" }
          : {
              status: "paid" as const,
              reference: "OK",
              amountCents: 1000,
              currency: "USD",
            },
      chargeCard: async () => undefined,
    };
    expect(
      await world.charge(at("2031-04-01", "16"), { chargeId }, { ...silent, ...declining }),
    ).toBe("paid");
    expect(await world.attempts(chargeId)).toMatchObject([
      { cause: "scheduled", result: "declined" },
      { cause: "new_card", result: "paid" },
    ]);
  });

  it("goes back to where it was after a staff try that fails", async () => {
    const { account, chargeId } = await unpaid("declined");
    for (const day of ["2031-04-01", "2031-04-04", "2031-04-08"]) {
      await world.charge(at(day), { chargeId });
    }
    expect(await world.charge(at("2031-04-20"), { chargeId, cause: "staff" })).toBe("declined");
    expect(await state(account)).toEqual({ status: "failed", next: null, failed: "2031-04-08" });
    expect((await world.attempts(chargeId)).at(-1)).toMatchObject({ number: 4, cause: "staff" });
    expect(world.mail(account)).toHaveLength(4);
  });

  it("stays untouched by the calendar for a month before the start, and staff can still try it", async () => {
    const account = await world.account();
    await world.card(account, "approved");
    const { rows } = await handle.db.execute<{ id: string }>(sql`
      INSERT INTO plan_charge (workspace_id, month, currency, total_cents, next_attempt_on)
      VALUES (${account.id}, '2030-11', 'USD', 500, '2030-12-01') RETURNING id`);
    const chargeId = rows[0]!.id;
    expect((await world.tick(at("2031-04-01"))).jobs).not.toContain(chargeId);
    expect(await world.charge(at("2031-04-01"), { chargeId })).toBe("nothing_to_do");
    expect(await world.charge(at("2031-04-01"), { chargeId, cause: "staff" })).toBe("paid");
  });

  it("waits while staff stop charging, and goes on once they start it again", async () => {
    const { account, chargeId } = await unpaid("declined");
    await world.charge(at("2031-04-01"), { chargeId });
    await handle.db.execute(sql`UPDATE network_setting SET billing_first_month = NULL`);
    expect((await world.tick(at("2031-04-04"))).jobs).not.toContain(chargeId);
    expect(await world.charge(at("2031-04-04"), { chargeId })).toBe("nothing_to_do");
    await world.start();
    expect((await world.tick(at("2031-04-05"))).jobs).toContain(chargeId);
    expect((await state(account)).status).toBe("declined");
  });
});
