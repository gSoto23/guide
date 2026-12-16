import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { Plan } from "@guidesk/domain";
import {
  createDb,
  membership,
  planCard,
  planCharge,
  planChargeAttempt,
  planChargeLine,
  property,
  propertyPlanChange,
  securityEvent,
  user,
  withRlsContext,
  workspace,
  workspaceDataKey,
  workspacePriceChange,
  type DbHandle,
  type Transaction,
} from "../../src/index.js";

/**
 * Card billing in the database (spec 034b, migration 0067): who reads what, one card on file, one
 * charge per month, the days each house spends on each plan, the owner's plan changes, and cards
 * that leave with their owner.
 */
let handle: DbHandle;
const owner = `owner-${randomUUID()}`;
const admin = `admin-${randomUUID()}`;
const agent = `agent-${randomUUID()}`;
const stranger = `stranger-${randomUUID()}`;

interface Account {
  id: string;
  houses: string[];
}

async function account(
  plans: Plan[] = [],
  settings: Partial<typeof workspace.$inferInsert> = {},
): Promise<Account> {
  const id = randomUUID();
  await handle.db
    .insert(workspace)
    .values({ id, name: "Hospedajes Ensayo", createdBy: owner, ...settings });
  await handle.db.insert(membership).values([
    { workspaceId: id, userId: owner, role: "owner" },
    { workspaceId: id, userId: admin, role: "admin" },
    { workspaceId: id, userId: agent, role: "agent" },
  ]);
  const houses: string[] = [];
  for (const plan of plans) houses.push(await house(id, plan));
  return { id, houses };
}

const houseValues = (workspaceId: string, plan: Plan) => ({
  workspaceId,
  name: "Casa Ensayo",
  guideLanguages: ["es" as const],
  setupStatus: "needs_details" as const,
  source: "manual" as const,
  plan,
  createdBy: owner,
});

async function house(workspaceId: string, plan: Plan): Promise<string> {
  const [row] = await handle.db
    .insert(property)
    .values(houseValues(workspaceId, plan))
    .returning({ id: property.id });
  return row!.id;
}

async function card(workspaceId: string, removed = false): Promise<string> {
  const id = randomUUID();
  const [key] = await handle.db
    .insert(workspaceDataKey)
    .values({ workspaceId, wrappedKey: Buffer.alloc(40), kmsKeyId: "test", status: "retired" })
    .returning({ id: workspaceDataKey.id });
  await handle.db.insert(planCard).values({
    id,
    workspaceId,
    provider: "simulated",
    tokenCiphertext: Buffer.from("ciphertext"),
    dataKeyId: key!.id,
    brand: "Visa",
    last4: "4242",
    addedBy: owner,
    ...(removed ? { removedAt: new Date(), removedReason: "replaced" as const } : {}),
  });
  return id;
}

const as = <T>(userId: string, workspaceId: string, run: (tx: Transaction) => Promise<T>) =>
  withRlsContext(handle.db, { userId, workspaceId }, run);

const setPlan = (userId: string, workspaceId: string, propertyId: string, plan: Plan) =>
  as(userId, workspaceId, (tx) =>
    tx.execute(
      sql`SELECT owner_set_property_plan(${workspaceId}, ${propertyId}, ${plan}) AS before`,
    ),
  );

const days = (propertyId: string) =>
  handle.db
    .select({
      day: propertyPlanChange.day,
      plan: propertyPlanChange.plan,
      activeAfter: propertyPlanChange.activeAfter,
    })
    .from(propertyPlanChange)
    .where(eq(propertyPlanChange.propertyId, propertyId))
    .orderBy(propertyPlanChange.day);

/** The database's error code, through drizzle's wrapper. */
async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "none";
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause;
    return cause?.code ?? (error as { code?: string }).code ?? "unknown";
  }
}

let today: string;

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"));
  await handle.db.insert(user).values(
    [owner, admin, agent, stranger].map((id) => ({
      id,
      name: "Persona Ensayo",
      email: `${id}@example.test`,
    })),
  );
  const result = await handle.db.execute<{ today: string }>(
    sql`SELECT (now() AT TIME ZONE 'America/Costa_Rica')::date::text AS today`,
  );
  today = result.rows[0]!.today;
});

afterAll(() => handle.pool.end());

describe("who reads the billing tables (AC-SEC-002)", () => {
  it("gives owners and admins the card's brand, and nobody the token", async () => {
    const own = await account(["pro"]);
    await card(own.id);
    for (const member of [owner, admin]) {
      const rows = await as(member, own.id, (tx) =>
        tx.select({ brand: planCard.brand, last4: planCard.last4 }).from(planCard),
      );
      expect(rows).toEqual([{ brand: "Visa", last4: "4242" }]);
      for (const column of [planCard.tokenCiphertext, planCard.dataKeyId]) {
        expect(
          await codeOf(as(member, own.id, (tx) => tx.select({ value: column }).from(planCard))),
        ).toBe("42501");
      }
    }
  });

  it("gives an agent and another account's owner no row", async () => {
    const own = await account(["pro"], { proPriceCents: 400 });
    await card(own.id);
    const [charge] = await handle.db
      .insert(planCharge)
      .values({
        workspaceId: own.id,
        month: "2027-03",
        currency: "USD",
        totalCents: 500,
        nextAttemptOn: "2027-04-01",
      })
      .returning({ id: planCharge.id });
    await handle.db.insert(planChargeLine).values({
      chargeId: charge!.id,
      propertyId: own.houses[0]!,
      propertyName: "Casa Ensayo",
      plan: "pro",
      priceCents: 500,
      days: 31,
      amountCents: 500,
    });
    await handle.db.insert(planChargeAttempt).values({
      chargeId: charge!.id,
      number: 1,
      cause: "scheduled",
      orderNumber: `GD-${randomUUID()}`,
      previousStatus: "scheduled",
    });
    const other = await account();
    await handle.db.insert(membership).values({
      workspaceId: other.id,
      userId: stranger,
      role: "agent",
    });
    const counts = (member: string, workspaceId: string) =>
      as(member, workspaceId, async (tx) => {
        const found: number[] = [];
        for (const table of [
          "plan_card",
          "plan_charge",
          "plan_charge_line",
          "plan_charge_attempt",
          "property_plan_change",
          "workspace_price_change",
        ]) {
          const result = await tx.execute<{ n: number }>(
            sql`SELECT count(*)::int AS n FROM ${sql.identifier(table)}`,
          );
          found.push(result.rows[0]!.n);
        }
        return found;
      });
    expect(await counts(owner, own.id)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(await counts(admin, own.id)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(await counts(agent, own.id)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(await counts(stranger, other.id)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(await counts(stranger, own.id)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("lets no request write them, nor read the card saves and the simulated orders", async () => {
    const own = await account(["pro"]);
    await card(own.id);
    const tries = [
      sql`UPDATE plan_card SET last4 = '1111'`,
      sql`DELETE FROM plan_card`,
      sql`INSERT INTO plan_charge (workspace_id, month, currency, total_cents) VALUES (${own.id}, '2027-03', 'USD', 1)`,
      sql`UPDATE plan_charge SET status = 'waived'`,
      sql`DELETE FROM property_plan_change`,
      sql`UPDATE workspace_price_change SET pro_cents = 0`,
      sql`SELECT waived_note FROM plan_charge`,
      sql`SELECT order_number FROM plan_charge_attempt`,
      sql`SELECT 1 FROM card_save`,
      sql`SELECT 1 FROM simulated_gateway_order`,
    ];
    const codes: string[] = [];
    for (const statement of tries) {
      codes.push(await codeOf(as(owner, own.id, (tx) => tx.execute(statement))));
    }
    expect(codes).toEqual(tries.map(() => "42501"));
  });
});

describe("one card and one charge (FR-013, AC-SEC-003)", () => {
  it("keeps one card on file", async () => {
    const own = await account();
    await card(own.id, true);
    await card(own.id);
    expect(await codeOf(card(own.id))).toBe("23505");
  });

  it("keeps one charge per account and month, one waiting attempt and unique orders", async () => {
    const own = await account();
    const charge = (month: string) =>
      handle.db
        .insert(planCharge)
        .values({
          workspaceId: own.id,
          month,
          currency: "USD",
          totalCents: 500,
          nextAttemptOn: "2027-04-01",
        })
        .returning({ id: planCharge.id });
    const [first] = await charge("2027-03");
    expect(await codeOf(charge("2027-03"))).toBe("23505");
    const [second] = await charge("2027-04");
    const orderNumber = `GD-${randomUUID()}`;
    const attempt = (chargeId: string, number: number, order: string) =>
      handle.db.insert(planChargeAttempt).values({
        chargeId,
        number,
        cause: "scheduled",
        orderNumber: order,
        previousStatus: "scheduled",
      });
    await attempt(first!.id, 1, orderNumber);
    expect(await codeOf(attempt(first!.id, 2, `GD-${randomUUID()}`))).toBe("23505");
    expect(await codeOf(attempt(second!.id, 1, orderNumber))).toBe("23505");
  });

  it("never changes a charge's month or amount, and closes it for good", async () => {
    const own = await account();
    const [row] = await handle.db
      .insert(planCharge)
      .values({
        workspaceId: own.id,
        month: "2027-03",
        currency: "USD",
        totalCents: 500,
        nextAttemptOn: "2027-04-01",
      })
      .returning({ id: planCharge.id });
    const update = (values: Partial<typeof planCharge.$inferInsert>) =>
      handle.db.update(planCharge).set(values).where(eq(planCharge.id, row!.id));
    expect(await codeOf(update({ totalCents: 1 }))).toBe("23514");
    expect(await codeOf(update({ month: "2027-02" }))).toBe("23514");
    expect(await codeOf(update({ status: "paid" }))).toBe("23514");
    await update({
      status: "paid",
      paidAt: new Date(),
      resolvedOn: "2027-04-01",
      receiptReference: `SIM-${randomUUID()}`,
    });
    expect(
      await codeOf(
        update({
          status: "failed",
          paidAt: null,
          resolvedOn: null,
          receiptReference: null,
          failedOn: "2027-04-08",
        }),
      ),
    ).toBe("23514");
  });
});

describe("the days of each plan (FR-011)", () => {
  it("records a new house, and the plan at the end of the day", async () => {
    const own = await account(["free"]);
    const [id] = own.houses;
    expect(await days(id!)).toEqual([{ day: today, plan: "free", activeAfter: true }]);
    await handle.db.update(property).set({ plan: "pro" }).where(eq(property.id, id!));
    await handle.db.update(property).set({ plan: "business" }).where(eq(property.id, id!));
    expect(await days(id!)).toEqual([{ day: today, plan: "business", activeAfter: true }]);
  });

  it("records a removal and a restore, and nothing for a removed house's own changes", async () => {
    const own = await account(["pro"]);
    const [id] = own.houses;
    const removed = { status: "removed" as const, removedAt: new Date(), purgeAfter: new Date() };
    await handle.db.update(property).set(removed).where(eq(property.id, id!));
    expect(await days(id!)).toEqual([{ day: today, plan: "pro", activeAfter: false }]);
    await handle.db.update(property).set({ plan: "free" }).where(eq(property.id, id!));
    expect(await days(id!)).toEqual([{ day: today, plan: "pro", activeAfter: false }]);
    await handle.db
      .update(property)
      .set({ status: "active", removedAt: null, purgeAfter: null })
      .where(eq(property.id, id!));
    expect(await days(id!)).toEqual([{ day: today, plan: "free", activeAfter: true }]);
  });

  it("keeps the days of a purged house until the account goes", async () => {
    const own = await account(["pro"]);
    const [id] = own.houses;
    await handle.db.delete(property).where(eq(property.id, id!));
    expect(await days(id!)).toHaveLength(1);
    await handle.db.delete(workspace).where(eq(workspace.id, own.id));
    expect(await days(id!)).toHaveLength(0);
  });

  it("stops at the account's deletion and starts again on its restore", async () => {
    const own = await account(["pro", "free"]);
    const [pro, free] = own.houses;
    await as(owner, own.id, (tx) => tx.execute(sql`SELECT schedule_workspace_deletion(${own.id})`));
    expect(await days(pro!)).toEqual([{ day: today, plan: "pro", activeAfter: false }]);
    // Staff may still set plans meanwhile: that is no billed day.
    await handle.db.update(property).set({ plan: "business" }).where(eq(property.id, pro!));
    expect(await days(pro!)).toEqual([{ day: today, plan: "pro", activeAfter: false }]);
    await as(owner, own.id, (tx) => tx.execute(sql`SELECT restore_workspace(${own.id})`));
    expect(await days(pro!)).toEqual([{ day: today, plan: "business", activeAfter: true }]);
    expect(await days(free!)).toEqual([{ day: today, plan: "free", activeAfter: true }]);
  });

  it("records volume prices: at once for a new account, the next day for a change", async () => {
    const prices = (workspaceId: string) =>
      handle.db
        .select({
          day: workspacePriceChange.effectiveOn,
          pro: workspacePriceChange.proCents,
          business: workspacePriceChange.businessCents,
        })
        .from(workspacePriceChange)
        .where(eq(workspacePriceChange.workspaceId, workspaceId))
        .orderBy(workspacePriceChange.effectiveOn);
    const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000)
      .toISOString()
      .slice(0, 10);
    const list = await account();
    expect(await prices(list.id)).toEqual([]);
    const volume = await account([], { proPriceCents: 400 });
    await handle.db.update(workspace).set({ proPriceCents: 0 }).where(eq(workspace.id, volume.id));
    await handle.db
      .update(workspace)
      .set({ proPriceCents: null, businessPriceCents: 900 })
      .where(eq(workspace.id, volume.id));
    expect(await prices(volume.id)).toEqual([
      { day: today, pro: 400, business: null },
      { day: tomorrow, pro: null, business: 900 },
    ]);
  });
});

describe("the owner's plan changes (FR-007 to FR-010)", () => {
  it("changes a plan with a card, records it and marks an open A7 page as stale", async () => {
    const own = await account(["free"]);
    await card(own.id);
    const [id] = own.houses;
    const result = await setPlan(owner, own.id, id!, "pro");
    expect(result.rows[0]).toEqual({ before: "free" });
    const [row] = await handle.db
      .select({ plan: property.plan, changedAt: workspace.planChangedAt })
      .from(property)
      .innerJoin(workspace, eq(workspace.id, property.workspaceId))
      .where(eq(property.id, id!));
    expect(row).toEqual({ plan: "pro", changedAt: expect.any(Date) });
    const events = await handle.db
      .select({
        type: securityEvent.type,
        actor: securityEvent.actorUserId,
        metadata: securityEvent.metadata,
      })
      .from(securityEvent)
      .where(eq(securityEvent.targetId, id!));
    expect(events).toEqual([
      { type: "property.plan_changed", actor: owner, metadata: { from: "free", to: "pro" } },
    ]);
  });

  it("refuses everyone but the owner, a paid plan without a card and a third Free house", async () => {
    const own = await account(["free", "free", "pro"]);
    const [first, , third] = own.houses;
    expect(await codeOf(setPlan(admin, own.id, first!, "pro"))).toBe("GD403");
    expect(await codeOf(setPlan(agent, own.id, first!, "pro"))).toBe("GD403");
    expect(await codeOf(setPlan(stranger, own.id, first!, "pro"))).toBe("GD403");
    expect(await codeOf(setPlan(owner, own.id, first!, "pro"))).toBe("GD402");
    expect(await codeOf(setPlan(owner, own.id, third!, "free"))).toBe("GD409");
    const other = await account(["free"]);
    expect(await codeOf(setPlan(owner, own.id, other.houses[0]!, "pro"))).toBe("GD404");
    // A removed card does not count, and moving down needs none.
    await card(own.id, true);
    expect(await codeOf(setPlan(owner, own.id, first!, "business"))).toBe("GD402");
    await handle.db.delete(property).where(eq(property.id, first!));
    expect(await codeOf(setPlan(owner, own.id, third!, "free"))).toBe("none");
  });

  it("never leaves 3 Free houses when two changes run at once", async () => {
    const own = await account(["free", "pro", "pro"]);
    const [, second, third] = own.houses;
    const codes = await Promise.all([
      codeOf(setPlan(owner, own.id, second!, "free")),
      codeOf(setPlan(owner, own.id, third!, "free")),
    ]);
    expect(codes.sort()).toEqual(["GD409", "none"]);
  });

  it("lets only the owner with a card create a house on a paid plan", async () => {
    const own = await account(["free", "free"]);
    const create = (member: string, plan: Plan) =>
      as(member, own.id, (tx) => tx.insert(property).values(houseValues(own.id, plan)));
    expect(await codeOf(create(owner, "business"))).toBe("42501");
    await card(own.id);
    expect(await codeOf(create(admin, "business"))).toBe("42501");
    expect(await codeOf(create(owner, "business"))).toBe("none");
    expect(
      await codeOf(
        as(owner, own.id, (tx) =>
          tx.update(property).set({ plan: "free" }).where(eq(property.workspaceId, own.id)),
        ),
      ),
    ).toBe("42501");
  });
});

describe("a card leaves with its owner, and before its account (FR-005, research R11)", () => {
  it("removes the card when the ownership moves, and keeps its token until it is deleted", async () => {
    const own = await account(["pro"]);
    const id = await card(own.id);
    const [target] = await handle.db
      .select({ id: membership.id })
      .from(membership)
      .where(sql`${membership.workspaceId} = ${own.id} AND ${membership.userId} = ${admin}`);
    await as(owner, own.id, (tx) =>
      tx.execute(sql`SELECT * FROM transfer_ownership(${own.id}, ${target!.id})`),
    );
    const [row] = await handle.db.select().from(planCard).where(eq(planCard.id, id));
    expect(row).toMatchObject({ removedReason: "ownership", tokenCiphertext: expect.any(Buffer) });
    const events = await handle.db
      .select({ metadata: securityEvent.metadata })
      .from(securityEvent)
      .where(
        sql`${securityEvent.workspaceId} = ${own.id} AND ${securityEvent.type} = 'billing.card_removed'`,
      );
    expect(events).toEqual([{ metadata: { reason: "ownership" } }]);
  });

  it("waits to purge an account until the gateway deleted its card, then keeps its charges", async () => {
    const own = await account(["pro"], {
      status: "pending_deletion",
      deletedAt: new Date(),
      purgeAfter: new Date(Date.now() - 1000),
    });
    const id = await card(own.id, true);
    const [charge] = await handle.db
      .insert(planCharge)
      .values({
        workspaceId: own.id,
        month: "2027-03",
        currency: "USD",
        totalCents: 500,
        nextAttemptOn: "2027-04-01",
      })
      .returning({ id: planCharge.id });
    await handle.db.insert(planChargeLine).values({
      chargeId: charge!.id,
      propertyId: own.houses[0]!,
      propertyName: "Casa Ensayo",
      plan: "pro",
      priceCents: 500,
      days: 31,
      amountCents: 500,
    });
    const exists = async () =>
      (await handle.db.select().from(workspace).where(eq(workspace.id, own.id))).length === 1;
    await handle.db.execute(sql`SELECT * FROM purge_due_workspaces()`);
    expect(await exists()).toBe(true);
    await handle.db
      .update(planCard)
      .set({ tokenCiphertext: null, dataKeyId: null })
      .where(eq(planCard.id, id));
    await handle.db.execute(sql`SELECT * FROM purge_due_workspaces()`);
    expect(await exists()).toBe(false);
    const [kept] = await handle.db
      .select({ workspaceId: planCharge.workspaceId, name: planChargeLine.propertyName })
      .from(planCharge)
      .innerJoin(planChargeLine, eq(planChargeLine.chargeId, planCharge.id))
      .where(eq(planCharge.id, charge!.id));
    expect(kept).toEqual({ workspaceId: null, name: "" });
  });
});
