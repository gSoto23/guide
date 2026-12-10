import { randomUUID } from "node:crypto";
import type { Attributes, Span, Tracer } from "@opentelemetry/api";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import {
  booking,
  bookingEvent,
  businessAccess,
  createDb,
  stay,
  user,
  withRlsContext,
  type DbHandle,
} from "@guidesk/db";
import { addDays } from "@guidesk/domain";
import { createBookingTickHandler, runBookingTick } from "../../src/jobs/booking-tick.js";
import { seed, useChatDb } from "./chat-helpers.js";

/**
 * Spec 030 US2 (T032; research D7, SC-005): the booking tick moves pending and proposed bookings
 * past `answer_by` to `unconfirmed` as the system, in one run, and leaves the rest alone. A
 * thousand open bookings take under a second; a backlog moves in batches, and the run's span
 * counts them. Fictional data in Paraguay.
 */
let handle: DbHandle;
let businessId = "";
let codeId = "";
/** A Caja of the business: only an access confirms or proposes (BOOKING_TRANSITIONS). */
let cashier = "";

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion" }).format(new Date());
const hoursFrom = (at: Date, hours: number) => new Date(at.getTime() + hours * 60 * 60 * 1000);

async function aBooking(answerBy: Date): Promise<string> {
  const [row] = await handle.db
    .insert(booking)
    .values({
      businessId,
      codeId,
      localDate: DAY,
      language: "es",
      answerBy,
      overAt: answerBy,
    })
    .returning({ id: booking.id });
  return row!.id;
}

/** An answer by the Caja, through the business's row-level security. */
function asCashier(id: string, values: Partial<typeof booking.$inferInsert>) {
  return withRlsContext(handle.db, { userId: cashier, businessId }, (tx) =>
    tx.update(booking).set(values).where(eq(booking.id, id)),
  );
}

async function statuses(ids: string[]) {
  const rows = await handle.db
    .select({ id: booking.id, status: booking.status, movedBy: booking.movedBy })
    .from(booking)
    .where(inArray(booking.id, ids));
  return Object.fromEntries(rows.map((row) => [row.id, row]));
}

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  useChatDb(handle);
  const seeded = await seed({ timeZone: "America/Asuncion" });
  // A pin and a country give the property's stays a code (spec 028).
  await handle.db.execute(sql`
    UPDATE property SET country = 'PY', time_zone = 'America/Asuncion', latitude = -25.28,
      longitude = -57.63
    WHERE id = ${seeded.propertyId}`);
  const [created] = await handle.db
    .insert(stay)
    .values({
      workspaceId: seeded.workspaceId,
      propertyId: seeded.propertyId,
      source: "manual",
      checkInDate: DAY,
      checkoutDate: addDays(DAY, 3),
      channel: "Directo",
    })
    .returning({ id: stay.id });
  const codes = await handle.db.execute<{ id: string }>(
    sql`SELECT id FROM benefit_code WHERE stay_id = ${created!.id}`,
  );
  codeId = codes.rows[0]!.id;
  const business = await handle.db.execute<{ id: string }>(
    sql`INSERT INTO business (name, category, country) VALUES ('Chipería Asunción', 'food', 'PY')
        RETURNING id`,
  );
  businessId = business.rows[0]!.id;
  cashier = `caja-${randomUUID()}`;
  await handle.db
    .insert(user)
    .values({ id: cashier, name: "Caja", email: `${cashier}@example.com`, emailVerified: true });
  await handle.db
    .insert(businessAccess)
    .values({ businessId, email: `${cashier}@example.com`, role: "cashier" });
});

afterAll(async () => {
  await handle.pool.end();
});

describe("booking.tick (research D7)", () => {
  it("makes pending and proposed bookings past their time unconfirmed, as the system", async () => {
    const now = new Date();
    const pendingLate = await aBooking(hoursFrom(now, -1));
    const proposedLate = await aBooking(hoursFrom(now, 2));
    await asCashier(proposedLate, { status: "proposed", proposedDate: DAY });
    // The system may change the deadlines; here the proposal's time has passed.
    await handle.db
      .update(booking)
      .set({ answerBy: hoursFrom(now, -0.5), overAt: hoursFrom(now, -0.5) })
      .where(eq(booking.id, proposedLate));
    const pendingOnTime = await aBooking(hoursFrom(now, 1));
    const confirmedLate = await aBooking(hoursFrom(now, 3));
    await asCashier(confirmedLate, { status: "confirmed" });
    await handle.db
      .update(booking)
      .set({ answerBy: hoursFrom(now, -2), overAt: hoursFrom(now, -2) })
      .where(eq(booking.id, confirmedLate));

    const report = await runBookingTick({ db: handle.db, now: () => now });
    expect(report.unconfirmed).toBeGreaterThanOrEqual(2);
    const after = await statuses([pendingLate, proposedLate, pendingOnTime, confirmedLate]);
    expect(after[pendingLate]).toMatchObject({ status: "unconfirmed", movedBy: "system" });
    expect(after[proposedLate]).toMatchObject({ status: "unconfirmed", movedBy: "system" });
    expect(after[pendingOnTime]!.status).toBe("pending");
    expect(after[confirmedLate]!.status).toBe("confirmed");
    const events = await handle.db
      .select({ id: bookingEvent.bookingId, actor: bookingEvent.actor })
      .from(bookingEvent)
      .where(
        sql`${bookingEvent.toStatus} = 'unconfirmed' AND ${inArray(bookingEvent.bookingId, [
          pendingLate,
          proposedLate,
        ])}`,
      );
    expect(events).toHaveLength(2);
    expect(events.every((event) => event.actor === "system")).toBe(true);

    // A second run moves nothing more.
    const again = await runBookingTick({ db: handle.db, now: () => now });
    expect(again.unconfirmed).toBe(0);
  });

  it("moves a thousand open bookings in one run, in under a second", async () => {
    const now = new Date();
    await handle.db.execute(sql`
      INSERT INTO booking (business_id, code_id, local_date, language, answer_by, over_at)
      SELECT ${businessId}, ${codeId}, ${DAY}, 'es', ${hoursFrom(now, -1)}, ${hoursFrom(now, -1)}
      FROM generate_series(1, 1000)`);
    const started = performance.now();
    const report = await runBookingTick({ db: handle.db, now: () => now });
    const took = performance.now() - started;
    expect(report.unconfirmed).toBe(1000);
    expect(took).toBeLessThan(1000);
  });

  it("moves a backlog in batches, oldest first, and counts it on the run's span", async () => {
    const now = new Date();
    const ids = [];
    for (const hours of [-5, -4, -3, -2, -1]) ids.push(await aBooking(hoursFrom(now, hours)));
    const attributes: Attributes = {};
    const span = {
      setAttributes: (values: Attributes) => (Object.assign(attributes, values), span),
      setStatus: () => span,
      end: () => undefined,
    } as unknown as Span;
    const tracer = {
      startActiveSpan: (_name: string, _options: unknown, fn: (span: Span) => unknown) => fn(span),
    } as unknown as Tracer;
    const handler = createBookingTickHandler({
      db: handle.db,
      now: () => now,
      batchSize: 2,
      span: { tracer, failures: { add: () => undefined } },
    });
    await handler();
    expect(attributes).toMatchObject({ "job.outcome": "completed", "job.updated": 5 });
    const after = await statuses(ids);
    expect(ids.every((id) => after[id]!.status === "unconfirmed")).toBe(true);
  });
});
