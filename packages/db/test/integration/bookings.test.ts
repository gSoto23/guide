import { randomUUID } from "node:crypto";
import { BOOKING_TRANSITIONS, canMove } from "@guidesk/domain";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  booking,
  bookingEvent,
  business,
  codeValidation,
  createDb,
  withRlsContext,
  type DbHandle,
} from "../../src/index.js";
import {
  aCode,
  aPurchase,
  asAccess,
  expectDbError,
  providerWorld,
  type ProviderWorld,
} from "./provider-fixtures.js";

/**
 * Spec 030 T007 (data model, research D6, D8, D14): forced row-level security on bookings and
 * their events; a business reads and answers only its own bookings, through the granted columns;
 * hosts and other businesses read nothing; staff read everything; booking_guard allows only the
 * listed moves and stamps the answer; booking_log writes one event per creation and status move
 * with the actor; the checks hold. Fictional data.
 */
let handle: DbHandle;
let world: ProviderWorld;
let code: { id: string; code: string };

const inHours = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000);
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date());

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  world = await providerWorld(handle);
  code = await aCode(world);
});

afterAll(async () => {
  await handle.pool.end();
});

/** A new booking, created on the system handle as the guest API does. */
async function aBooking(
  values: Partial<typeof booking.$inferInsert> = {},
  options: { asGuest?: boolean } = {},
): Promise<string> {
  const row = {
    businessId: world.bizA,
    codeId: code.id,
    localDate: DAY,
    localTime: "19:00",
    partySize: 2,
    language: "es" as const,
    answerBy: inHours(2),
    overAt: inHours(2),
    ...values,
  };
  return handle.db.transaction(async (tx) => {
    if (options.asGuest)
      await tx.execute(sql`SELECT set_config('app.booking_actor', 'guest', true)`);
    const [inserted] = await tx.insert(booking).values(row).returning({ id: booking.id });
    return inserted!.id;
  });
}

/** A guest move, as the guest API makes it on the system handle after the stay-link check. */
function guestSet(id: string, values: Partial<typeof booking.$inferInsert>) {
  return handle.db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.booking_actor', 'guest', true)`);
    await tx.update(booking).set(values).where(eq(booking.id, id));
  });
}

/** A system move (the worker, the tie and cancel triggers' callers). */
function systemSet(id: string, values: Partial<typeof booking.$inferInsert>) {
  return handle.db.update(booking).set(values).where(eq(booking.id, id));
}

async function statusOf(id: string) {
  const [row] = await handle.db.select().from(booking).where(eq(booking.id, id));
  return row!;
}

async function eventsOf(id: string) {
  return handle.db
    .select()
    .from(bookingEvent)
    .where(eq(bookingEvent.bookingId, id))
    .orderBy(bookingEvent.at, bookingEvent.id);
}

describe("row-level security (research D14)", () => {
  it("is enabled and forced on both tables", async () => {
    const result = await handle.db.execute<{ relname: string; on: boolean; forced: boolean }>(
      sql`SELECT relname, relrowsecurity AS on, relforcerowsecurity AS forced FROM pg_class
        WHERE relname IN ('booking', 'booking_event') ORDER BY relname`,
    );
    expect(result.rows).toEqual([
      { relname: "booking", on: true, forced: true },
      { relname: "booking_event", on: true, forced: true },
    ]);
  });

  it("lets a business read only its own bookings and their events", async () => {
    const mine = await aBooking();
    const theirs = await aBooking({ businessId: world.bizB });
    const read = (userId: string, businessId: string) =>
      asAccess(world, userId, businessId, async (tx) => ({
        bookings: (
          await tx
            .select({ id: booking.id })
            .from(booking)
            .where(inArray(booking.id, [mine, theirs]))
        ).map((row) => row.id),
        events: (
          await tx
            .select({ id: bookingEvent.bookingId })
            .from(bookingEvent)
            .where(inArray(bookingEvent.bookingId, [mine, theirs]))
        ).map((row) => row.id),
      }));
    expect(await read(world.cashier, world.bizA)).toEqual({ bookings: [mine], events: [mine] });
    expect(await read(world.owner, world.bizA)).toEqual({ bookings: [mine], events: [mine] });
    expect(await read(world.otherCashier, world.bizB)).toEqual({
      bookings: [theirs],
      events: [theirs],
    });
    // An access of B claiming business A gets no access settings, so nothing.
    expect(await read(world.otherCashier, world.bizA)).toEqual({ bookings: [], events: [] });
  });

  it("shows hosts nothing and staff everything", async () => {
    const mine = await aBooking();
    const theirs = await aBooking({ businessId: world.bizB });
    const ids = [mine, theirs];
    const hostRows = await withRlsContext(
      handle.db,
      { userId: world.host, workspaceId: world.ws },
      async (tx) => ({
        bookings: await tx.select().from(booking).where(inArray(booking.id, ids)),
        events: await tx.select().from(bookingEvent).where(inArray(bookingEvent.bookingId, ids)),
      }),
    );
    expect(hostRows).toEqual({ bookings: [], events: [] });
    const staffRows = await withRlsContext(handle.db, { userId: world.staff }, async (tx) => ({
      bookings: await tx.select({ id: booking.id }).from(booking).where(inArray(booking.id, ids)),
      events: await tx
        .select({ id: bookingEvent.id })
        .from(bookingEvent)
        .where(inArray(bookingEvent.bookingId, ids)),
    }));
    expect(staffRows.bookings.map((row) => row.id).sort()).toEqual([...ids].sort());
    expect(staffRows.events).toHaveLength(2);
    const staffChanged = await withRlsContext(handle.db, { userId: world.staff }, (tx) =>
      tx
        .update(booking)
        .set({ status: "confirmed" })
        .where(eq(booking.id, mine))
        .returning({ id: booking.id }),
    );
    expect(staffChanged).toEqual([]);
    expect((await statusOf(mine)).status).toBe("pending");
  });

  it("gives a business its booking's code and dates through provider_booking_codes, and no one else", async () => {
    const mine = await aBooking();
    const theirs = await aBooking({ businessId: world.bizB });
    const codes = (tx: Parameters<Parameters<typeof asAccess>[3]>[0]) =>
      tx.execute<Record<string, unknown>>(
        sql`SELECT * FROM provider_booking_codes(ARRAY[${mine}, ${theirs}]::uuid[])`,
      );
    const { rows } = await asAccess(world, world.cashier, world.bizA, codes);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ booking_id: mine, code: code.code, revoked_at: null });
    // Only the code and the dates «Válido hasta» needs: nothing else of the stay or the house.
    expect(Object.keys(rows[0]!).sort()).toEqual(
      [
        "booking_id",
        "check_in_date",
        "checkout_date",
        "code",
        "extended_until",
        "revoked_at",
        "time_zone",
      ].sort(),
    );
    expect((await asAccess(world, world.otherCashier, world.bizB, codes)).rows).toEqual([
      expect.objectContaining({ booking_id: theirs }),
    ]);
    expect((await asAccess(world, world.otherCashier, world.bizA, codes)).rows).toEqual([]);
    const host = await withRlsContext(
      handle.db,
      { userId: world.host, workspaceId: world.ws },
      codes,
    );
    expect(host.rows).toEqual([]);
    const staff = await withRlsContext(handle.db, { userId: world.staff }, codes);
    expect(staff.rows).toEqual([]);
  });

  it("lets a business change only the granted columns, and never another business's rows", async () => {
    const mine = await aBooking();
    const theirs = await aBooking({ businessId: world.bizB });
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.update(booking).set({ note: "Otra cosa" }).where(eq(booking.id, mine)),
      ),
      /permission denied/,
    );
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.update(booking).set({ localDate: "2030-01-01" }).where(eq(booking.id, mine)),
      ),
      /permission denied/,
    );
    const changed = await asAccess(world, world.cashier, world.bizA, (tx) =>
      tx
        .update(booking)
        .set({ status: "confirmed" })
        .where(eq(booking.id, theirs))
        .returning({ id: booking.id }),
    );
    expect(changed).toEqual([]);
    expect((await statusOf(theirs)).status).toBe("pending");
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.insert(booking).values({
          businessId: world.bizA,
          codeId: code.id,
          localDate: DAY,
          language: "es",
          answerBy: inHours(2),
          overAt: inHours(2),
        }),
      ),
      /permission denied/,
    );
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.delete(booking).where(eq(booking.id, mine)),
      ),
      /permission denied/,
    );
  });
});

describe("booking_guard (research D6)", () => {
  it("stamps the answer from the access, whatever the request says", async () => {
    const id = await aBooking();
    const forged = new Date("2020-01-01T00:00:00Z");
    await asAccess(world, world.cashier, world.bizA, (tx) =>
      tx
        .update(booking)
        .set({
          status: "confirmed",
          answeredAt: forged,
          answeredByAccessId: world.accessOwner,
          answerBy: inHours(48),
        })
        .where(eq(booking.id, id)),
    );
    const row = await statusOf(id);
    expect(row.status).toBe("confirmed");
    expect(row.answeredByAccessId).toBe(world.accessCashier);
    expect(row.answeredAt!.getTime()).toBeGreaterThan(forged.getTime());
    // Only a proposal moves the deadlines.
    expect(Math.abs(row.answerBy.getTime() - inHours(2).getTime())).toBeLessThan(60_000);
  });

  it("lets a proposal set its date and deadlines", async () => {
    const id = await aBooking();
    await asAccess(world, world.owner, world.bizA, (tx) =>
      tx
        .update(booking)
        .set({
          status: "proposed",
          proposedDate: DAY,
          proposedTime: "20:00",
          answerBy: inHours(3),
          overAt: inHours(3),
        })
        .where(eq(booking.id, id)),
    );
    const row = await statusOf(id);
    expect(row).toMatchObject({
      status: "proposed",
      proposedDate: DAY,
      proposedTime: "20:00:00",
      answeredByAccessId: world.accessOwner,
    });
    expect(Math.abs(row.answerBy.getTime() - inHours(3).getTime())).toBeLessThan(60_000);
  });

  it("clears the proposal when the booking leaves proposed, and its event keeps it", async () => {
    const id = await aBooking();
    await asAccess(world, world.cashier, world.bizA, (tx) =>
      tx
        .update(booking)
        .set({ status: "proposed", proposedDate: DAY, proposedTime: "20:30" })
        .where(eq(booking.id, id)),
    );
    // The booking tick's move, on the system handle.
    await systemSet(id, { status: "unconfirmed" });
    const row = await statusOf(id);
    expect(row).toMatchObject({ status: "unconfirmed", proposedDate: null, proposedTime: null });
    const events = await eventsOf(id);
    expect(events.map((event) => [event.toStatus, event.proposedDate, event.proposedTime])).toEqual(
      [
        ["pending", null, null],
        ["proposed", DAY, "20:30:00"],
        ["unconfirmed", null, null],
      ],
    );
  });

  it("lets the guest accept a proposal and cancel (R1), logged as the guest", async () => {
    const proposed = await aBooking({}, { asGuest: true });
    await asAccess(world, world.cashier, world.bizA, (tx) =>
      tx
        .update(booking)
        .set({ status: "proposed", proposedDate: DAY, proposedTime: "20:30" })
        .where(eq(booking.id, proposed)),
    );
    // Accepting copies the proposal into the booking; the guard clears the proposal itself.
    await guestSet(proposed, { status: "confirmed", localDate: DAY, localTime: "20:30" });
    expect(await statusOf(proposed)).toMatchObject({
      status: "confirmed",
      localTime: "20:30:00",
      proposedDate: null,
      proposedTime: null,
    });
    // A guest's cancel is the guest's, whatever reason the request carried.
    await guestSet(proposed, { status: "cancelled", reason: "business_out" });
    expect(await statusOf(proposed)).toMatchObject({ status: "cancelled", reason: "guest" });
    const events = await eventsOf(proposed);
    expect(events.map(({ toStatus, actor }) => [toStatus, actor])).toEqual([
      ["pending", "guest"],
      ["proposed", "access"],
      ["confirmed", "guest"],
      ["cancelled", "guest"],
    ]);
  });

  it("refuses moves outside the table, by any actor", async () => {
    const id = await aBooking();
    const asCashier = (values: Partial<typeof booking.$inferInsert>) =>
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.update(booking).set(values).where(eq(booking.id, id)),
      );
    await expectDbError(asCashier({ status: "unconfirmed" }), /booking_move_refused/);
    await expectDbError(asCashier({ status: "no_show" }), /booking_move_refused/);
    await expectDbError(asCashier({ status: "cancelled" }), /booking_move_refused/);
    // A business write must be a move.
    await expectDbError(asCashier({ answerBy: inHours(5) }), /booking_no_move/);
    // Nobody moves a closed booking back.
    await systemSet(id, { status: "unconfirmed" });
    await expectDbError(systemSet(id, { status: "pending" }), /booking_move_refused/);
    const confirmed = await aBooking();
    await asAccess(world, world.cashier, world.bizA, (tx) =>
      tx.update(booking).set({ status: "confirmed" }).where(eq(booking.id, confirmed)),
    );
    // The guest may cancel (R1), but never mark a booking as came or as a no-show.
    await expectDbError(
      handle.db.transaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.booking_actor', 'guest', true)`);
        await tx.update(booking).set({ status: "no_show" }).where(eq(booking.id, confirmed));
      }),
      /booking_move_refused/,
    );
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.update(booking).set({ status: "pending" }).where(eq(booking.id, confirmed)),
      ),
      /booking_move_refused/,
    );
  });

  it("allows exactly the domain's moves", async () => {
    const result = await handle.db.execute<{ def: string }>(
      sql`SELECT pg_get_functiondef('booking_guard'::regproc) AS def`,
    );
    const inSql = [...result.rows[0]!.def.matchAll(/'([a-z_]+>[a-z_]+:[a-z]+)'/g)].map(
      (match) => match[1],
    );
    const inDomain = BOOKING_TRANSITIONS.filter(
      (row) => row.from !== null && canMove(row.from, row.to, row.actor),
    ).map((row) => `${row.from}>${row.to}:${row.actor}`);
    expect(inSql.length).toBeGreaterThan(0);
    expect([...inSql].sort()).toEqual([...inDomain].sort());
  });

  it("creates bookings only as new and pending", async () => {
    await expectDbError(aBooking({ status: "confirmed" }), /booking_not_new/);
    await expectDbError(
      aBooking({ answeredAt: new Date(), answeredByAccessId: world.accessCashier }),
      /booking_not_new/,
    );
  });

  it("refuses business moves once the business is out of the network", async () => {
    const other = await providerWorld(handle);
    const otherCode = await aCode(other);
    const [row] = await handle.db
      .insert(booking)
      .values({
        businessId: other.bizA,
        codeId: otherCode.id,
        localDate: DAY,
        language: "en",
        answerBy: inHours(2),
        overAt: inHours(4),
      })
      .returning({ id: booking.id });
    await handle.db.update(business).set({ status: "out" }).where(eq(business.id, other.bizA));
    await expectDbError(
      asAccess(other, other.cashier, other.bizA, (tx) =>
        tx.update(booking).set({ status: "confirmed" }).where(eq(booking.id, row!.id)),
      ),
      /business_not_writable|row-level security/,
    );
    // The system can still close it (research D9).
    await handle.db
      .update(booking)
      .set({ status: "cancelled", reason: "business_out" })
      .where(eq(booking.id, row!.id));
    expect((await statusOf(row!.id)).status).toBe("cancelled");
  });
});

describe("booking_log (research D6)", () => {
  it("writes one event per creation and status move, with the actor and access", async () => {
    const id = await aBooking({}, { asGuest: true });
    await systemSet(id, { note: "Mesa afuera" }); // not a move: no event
    await asAccess(world, world.cashier, world.bizA, (tx) =>
      tx.update(booking).set({ status: "confirmed" }).where(eq(booking.id, id)),
    );
    await systemSet(id, { status: "cancelled", reason: "stay_changed" });
    const events = await eventsOf(id);
    expect(
      events.map(({ fromStatus, toStatus, actor, accessId, reason }) => ({
        fromStatus,
        toStatus,
        actor,
        accessId,
        reason,
      })),
    ).toEqual([
      { fromStatus: null, toStatus: "pending", actor: "guest", accessId: null, reason: null },
      {
        fromStatus: "pending",
        toStatus: "confirmed",
        actor: "access",
        accessId: world.accessCashier,
        reason: null,
      },
      {
        fromStatus: "confirmed",
        toStatus: "cancelled",
        actor: "system",
        accessId: null,
        reason: "stay_changed",
      },
    ]);
  });

  it("takes the actor from the guard, so a definer function in an app transaction is the system", async () => {
    // As spec 030 T051's triggers will: a SECURITY DEFINER function moves a booking while the
    // transaction runs as guidesk_app, for a host (no access) or a business (an access).
    const fn = `test_booking_cancel_${randomUUID().replaceAll("-", "")}`;
    await handle.db.execute(
      sql.raw(`CREATE FUNCTION public.${fn}(p_id uuid) RETURNS void
        LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public
        AS $$ UPDATE public.booking SET status = 'cancelled', reason = 'stay_changed' WHERE id = p_id $$`),
    );
    await handle.db.execute(sql.raw(`GRANT EXECUTE ON FUNCTION public.${fn}(uuid) TO guidesk_app`));
    const confirmed = async () => {
      const id = await aBooking();
      await asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.update(booking).set({ status: "confirmed" }).where(eq(booking.id, id)),
      );
      return id;
    };
    const cancel = (id: string) => sql`SELECT ${sql.raw(`public.${fn}`)}(${id}::uuid)`;
    const byHost = await confirmed();
    const byBusiness = await confirmed();
    try {
      await withRlsContext(handle.db, { userId: world.host, workspaceId: world.ws }, (tx) =>
        tx.execute(cancel(byHost)),
      );
      await asAccess(world, world.owner, world.bizA, (tx) => tx.execute(cancel(byBusiness)));
    } finally {
      await handle.db.execute(sql.raw(`DROP FUNCTION public.${fn}(uuid)`));
    }
    for (const id of [byHost, byBusiness]) {
      const last = (await eventsOf(id)).at(-1);
      expect(last).toMatchObject({
        fromStatus: "confirmed",
        toStatus: "cancelled",
        actor: "system",
        accessId: null,
        reason: "stay_changed",
      });
      expect((await statusOf(id)).movedBy).toBe("system");
    }
  });

  it("never takes the actor from the request", async () => {
    const id = await aBooking({ movedBy: "access" }, { asGuest: true });
    expect((await statusOf(id)).movedBy).toBe("guest");
    await systemSet(id, { movedBy: "guest", note: "Otra mesa" });
    expect((await statusOf(id)).movedBy).toBe("guest");
    await systemSet(id, { movedBy: "access", status: "unconfirmed" });
    expect((await statusOf(id)).movedBy).toBe("system");
    expect((await eventsOf(id)).map((event) => event.actor)).toEqual(["guest", "system"]);
  });

  it("copies a proposal into its event", async () => {
    const id = await aBooking();
    await asAccess(world, world.owner, world.bizA, (tx) =>
      tx
        .update(booking)
        .set({ status: "proposed", proposedDate: DAY, proposedTime: "21:15" })
        .where(eq(booking.id, id)),
    );
    const [, proposal] = await eventsOf(id);
    expect(proposal).toMatchObject({
      actor: "access",
      accessId: world.accessOwner,
      proposedDate: DAY,
      proposedTime: "21:15:00",
    });
  });

  it("gives the application role no way to write events", async () => {
    const id = await aBooking();
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.insert(bookingEvent).values({
          bookingId: id,
          toStatus: "confirmed",
          actor: "access",
          accessId: world.accessCashier,
        }),
      ),
      /permission denied/,
    );
  });
});

describe("checks (data model)", () => {
  it("ties a reason to declined and cancelled only, from their own lists", async () => {
    // A business decline gets «No hay espacio» from the guard; the reason is never granted.
    const declined = await aBooking();
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx
          .update(booking)
          .set({ status: "declined", reason: "guest" })
          .where(eq(booking.id, declined)),
      ),
      /permission denied/,
    );
    await asAccess(world, world.cashier, world.bizA, (tx) =>
      tx.update(booking).set({ status: "declined" }).where(eq(booking.id, declined)),
    );
    expect(await statusOf(declined)).toMatchObject({ status: "declined", reason: "no_space" });
    const cancelled = await aBooking();
    await expectDbError(systemSet(cancelled, { status: "cancelled" }), /booking_reason_matches/);
    await expectDbError(
      systemSet(cancelled, { status: "cancelled", reason: "no_space" }),
      /booking_reason_matches/,
    );
    await expectDbError(systemSet(cancelled, { reason: "guest" }), /booking_reason_matches/);
    await systemSet(cancelled, { status: "cancelled", reason: "business_out" });
    expect((await statusOf(cancelled)).reason).toBe("business_out");
  });

  it("needs a proposed date exactly while proposed", async () => {
    const id = await aBooking();
    await expectDbError(
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx.update(booking).set({ status: "proposed" }).where(eq(booking.id, id)),
      ),
      /booking_proposal_matches/,
    );
    await asAccess(world, world.cashier, world.bizA, (tx) =>
      tx.update(booking).set({ status: "proposed", proposedDate: DAY }).where(eq(booking.id, id)),
    );
    // Leaving the proposal clears it (booking_guard); a date outside a proposal still fails.
    await systemSet(id, { status: "unconfirmed" });
    expect(await statusOf(id)).toMatchObject({ status: "unconfirmed", proposedDate: null });
    await expectDbError(systemSet(id, { proposedDate: DAY }), /booking_proposal_matches/);
  });

  it("keeps the answer's time and access together", async () => {
    const id = await aBooking();
    await expectDbError(systemSet(id, { answeredAt: new Date() }), /booking_answer_pair/);
  });

  it("marks came exactly when a purchase is tied", async () => {
    const id = await aBooking();
    await asAccess(world, world.cashier, world.bizA, (tx) =>
      tx.update(booking).set({ status: "confirmed" }).where(eq(booking.id, id)),
    );
    await expectDbError(systemSet(id, { status: "came" }), /booking_came_has_purchase/);
    const { id: purchaseId } = await aPurchase(world, code, 12_000);
    await systemSet(id, { status: "came", purchaseId });
    expect(await statusOf(id)).toMatchObject({ status: "came", purchaseId });
    const another = await aBooking();
    await asAccess(world, world.cashier, world.bizA, (tx) =>
      tx.update(booking).set({ status: "confirmed" }).where(eq(booking.id, another)),
    );
    await expectDbError(
      systemSet(another, { status: "came", purchaseId }),
      /booking_purchase_uq|duplicate key/,
    );
  });

  it("keeps the party between 1 and 20 and the note between 1 and 300 characters", async () => {
    await expectDbError(aBooking({ partySize: 0 }), /booking_party_range/);
    await expectDbError(aBooking({ partySize: 21 }), /booking_party_range/);
    await expectDbError(aBooking({ note: "" }), /booking_note_length/);
    await expectDbError(aBooking({ note: "x".repeat(301) }), /booking_note_length/);
    await expectDbError(aBooking({ language: "fr" as "es" }), /booking_language_valid/);
    await expectDbError(
      aBooking({ answerBy: inHours(3), overAt: inHours(2) }),
      /booking_over_after_answer/,
    );
    expect(await aBooking({ partySize: 20, note: "x".repeat(300), localTime: null })).toBeTruthy();
  });
});

describe("code_validation.booking_id (research D8)", () => {
  it("names only a booking of the same business and code", async () => {
    const mine = await aBooking();
    const theirs = await aBooking({ businessId: world.bizB });
    const validate = (bookingId: string) =>
      asAccess(world, world.cashier, world.bizA, (tx) =>
        tx
          .insert(codeValidation)
          .values({
            businessId: world.bizA,
            businessAccessId: world.accessCashier,
            benefitCodeId: code.id,
            workspaceId: world.ws,
            code: code.code,
            result: "valid",
            offerId: world.offerA,
            bookingId,
          })
          .returning({ id: codeValidation.id }),
      );
    await expectDbError(validate(theirs), /booking_not_found/);
    await expectDbError(validate(randomUUID()), /booking_not_found/);
    const otherCode = await aCode(world);
    const otherCodesBooking = await aBooking({ codeId: otherCode.id });
    await expectDbError(validate(otherCodesBooking), /booking_not_found/);
    expect(await validate(mine)).toHaveLength(1);
  });
});
