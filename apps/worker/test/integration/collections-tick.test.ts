import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb, type DbHandle } from "@guidesk/db";
import { costaRicaDate, statementStatusOn } from "@guidesk/domain";
import type { EmailMessage } from "@guidesk/integrations";
import {
  createCollectionsTickHandler,
  runCollectionsTick,
} from "../../src/jobs/collections-tick.js";

/**
 * Spec 031 US2 (T018; FR-014, FR-040): unpaid statements turn overdue from the 11th in Costa Rica
 * time with the first reminder to the owners only, the second from the 15th, each once; paid,
 * negative and zero statements stay as they are; from 1 October, a missing holiday list for next
 * year is a job failure. Fictional businesses.
 */
let handle: DbHandle;
let sent: EmailMessage[] = [];

function deps(now: Date) {
  return {
    db: handle.db,
    queueEmail: async (message: EmailMessage) => void sent.push(message),
    portalUrl: "https://portal.example",
    instructions: { es: "Instrucciones de prueba", en: "Test instructions" },
    now: () => now,
  };
}

const tick = (at: string) => runCollectionsTick(deps(new Date(at)));

interface Shop {
  id: string;
  owner: string;
  cashier: string;
}

async function aShop(name: string): Promise<Shop> {
  const { rows } = await handle.db.execute<{ id: string }>(
    sql`INSERT INTO business (name, category) VALUES (${name}, 'food') RETURNING id`,
  );
  const id = rows[0]!.id;
  const owner = `dueno-${randomUUID()}@example.com`;
  const cashier = `caja-${randomUUID()}@example.com`;
  await handle.db.execute(sql`
    INSERT INTO business_access (business_id, email, role, status, activated_at)
    VALUES (${id}, ${owner}, 'owner', 'active', now()), (${id}, ${cashier}, 'cashier', 'active', now())`);
  return { id, owner, cashier };
}

/** A statement of `month` due on the 10th of the next month, as the close inserts it. */
async function aStatement(
  shop: Shop,
  values: { commission: number; credits?: number; month?: string; paid?: boolean },
): Promise<string> {
  const month = values.month ?? "2026-11";
  const credits = values.credits ?? 0;
  const total = values.commission - credits;
  const paid = values.paid === true || total === 0;
  const { rows } = await handle.db.execute<{ id: string }>(sql`
    INSERT INTO business_statement (business_id, month, purchases_count, sales_crc, commission_crc,
      credits_crc, total_crc, invoice_reference, status, due_on, issued_at, paid_on, paid_method)
    VALUES (${shop.id}, ${month}, 1, 10000, ${values.commission}, ${credits}, ${total},
      ${`SIM-${month.replace("-", "")}-${String(Math.floor(Math.random() * 1e6)).padStart(6, "0")}`},
      ${paid ? "paid" : "sent"}, '2026-12-10', '2026-12-01T08:00:00Z',
      ${paid ? "2026-12-04" : null}, ${paid ? (total === 0 ? "none" : "transfer") : null})
    RETURNING id`);
  return rows[0]!.id;
}

async function stateOf(id: string) {
  const { rows } = await handle.db.execute<{
    status: string;
    reminder_1_at: Date | null;
    reminder_2_at: Date | null;
  }>(sql`SELECT status, reminder_1_at, reminder_2_at FROM business_statement WHERE id = ${id}`);
  return rows[0]!;
}

const to = (shop: Shop) => sent.filter((message) => message.to === shop.owner);

beforeAll(() => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
});

afterAll(async () => {
  await handle.pool.end();
});

describe("collections-tick (spec 031 US2)", () => {
  it("turns an unpaid statement overdue from the 11th and reminds the owners on the 11th and the 15th, once each", async () => {
    const shop = await aShop("Soda Recordatorio");
    const id = await aStatement(shop, { commission: 4_750 });
    sent = [];
    // 10 December, 20:00 in Costa Rica: still due.
    await tick("2026-12-11T02:00:00Z");
    expect((await stateOf(id)).status).toBe("sent");
    expect(to(shop)).toEqual([]);

    // 11 December, 01:00 in Costa Rica.
    await tick("2026-12-11T07:00:00Z");
    expect((await stateOf(id)).status).toBe("overdue");
    expect(to(shop).map((message) => message.template)).toEqual(["statement.reminder"]);
    expect(to(shop)[0]!.subject).toContain("está vencido");
    expect(to(shop)[0]!.text).toContain("₡4");
    expect(sent.some((message) => message.to === shop.cashier)).toBe(false);
    await tick("2026-12-11T08:00:00Z");
    await tick("2026-12-14T12:00:00Z");
    expect(to(shop)).toHaveLength(1);

    // 15 December in Costa Rica: the second, once.
    await tick("2026-12-15T12:00:00Z");
    await tick("2026-12-15T13:00:00Z");
    expect(to(shop)).toHaveLength(2);
    expect(to(shop)[1]!.subject).toContain("segundo recordatorio");
    const state = await stateOf(id);
    expect(state.reminder_1_at).not.toBeNull();
    expect(state.reminder_2_at).not.toBeNull();
  });

  it("marks overdue at the same instant as the screens' rule: the due day is not, from midnight in Costa Rica it is (spec 039 FR-095)", async () => {
    const cases = [
      { at: "2026-12-10T18:00:00Z", expected: "sent" }, // the due day, noon in Costa Rica
      { at: "2026-12-11T05:59:59Z", expected: "sent" }, // 23:59:59 on the due day
      { at: "2026-12-11T06:00:01Z", expected: "overdue" }, // 00:00:01 the day after
    ] as const;
    for (const { at, expected } of cases) {
      const id = await aStatement(await aShop(`Soda Medianoche ${at}`), { commission: 3_000 });
      await tick(at);
      const stored = (await stateOf(id)).status;
      const shown = statementStatusOn(
        { status: "sent", totalCrc: 3_000, dueOn: "2026-12-10" },
        costaRicaDate(new Date(at)),
      );
      expect([at, stored]).toEqual([at, expected]);
      expect([at, shown]).toEqual([at, expected]);
    }
  });

  it("reminds a statement whose payment was undone after the due date (audit S6)", async () => {
    const shop = await aShop("Soda Deshecha");
    const id = await aStatement(shop, { commission: 3_200, month: "2026-08" });
    // Staff undid the payment mark on the 12th: overdue, no reminder yet.
    await handle.db.execute(sql`UPDATE business_statement SET status = 'overdue' WHERE id = ${id}`);
    sent = [];
    await tick("2026-12-12T15:00:00Z");
    expect((await stateOf(id)).reminder_1_at).not.toBeNull();
    expect(to(shop).map((message) => message.template)).toEqual(["statement.reminder"]);
  });

  it("stamps a reminder only with its email queued: a failed queue changes nothing (review S3)", async () => {
    const shop = await aShop("Soda Cola Caída");
    const id = await aStatement(shop, { commission: 2_100, month: "2026-07" });
    const failing = {
      ...deps(new Date("2026-12-12T16:00:00Z")),
      queueEmail: async () => {
        throw new Error("queue down");
      },
    };
    await expect(runCollectionsTick(failing)).rejects.toThrow("queue down");
    expect(await stateOf(id)).toMatchObject({ status: "sent", reminder_1_at: null });
    sent = [];
    await tick("2026-12-12T16:00:00Z");
    expect((await stateOf(id)).reminder_1_at).not.toBeNull();
    expect(to(shop).map((message) => message.template)).toEqual(["statement.reminder"]);
  });

  it("leaves paid, negative and zero statements as they are", async () => {
    const shop = await aShop("Tienda Sin Cobro");
    const paid = await aStatement(shop, { commission: 2_000, paid: true });
    const negative = await aStatement(shop, { commission: 500, credits: 3_000, month: "2026-10" });
    const zero = await aStatement(shop, { commission: 1_000, credits: 1_000, month: "2026-09" });
    sent = [];
    await tick("2026-12-16T12:00:00Z");
    expect((await stateOf(paid)).status).toBe("paid");
    expect(await stateOf(negative)).toMatchObject({ status: "sent", reminder_1_at: null });
    expect((await stateOf(zero)).status).toBe("paid");
    expect(to(shop)).toEqual([]);
  });

  it("flags a missing holiday list for next year from 1 October", async () => {
    expect((await tick("2026-09-30T12:00:00Z")).holidaysMissing).toBe(false);
    // 2027 is listed.
    expect((await tick("2026-10-01T12:00:00Z")).holidaysMissing).toBe(false);
    // 2028 is not.
    expect((await tick("2027-10-01T12:00:00Z")).holidaysMissing).toBe(true);
    const failures: string[] = [];
    await createCollectionsTickHandler({
      ...deps(new Date("2027-10-01T12:00:00Z")),
      span: {
        failures: {
          add: (_value: number, attributes?: Record<string, unknown>) =>
            void failures.push(String(attributes?.["error.code"])),
        },
      },
    })();
    expect(failures).toEqual(["holidays_missing"]);
  });
});
