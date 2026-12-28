import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  ProviderBookingLink,
  ProviderBookingList,
  ProviderBookingView,
  ProviderBusiness,
} from "@guidesk/contracts";
import { addDays } from "@guidesk/domain";
import { BookingLinkService } from "../../src/bookings/link.service.js";
import { staffAccount } from "./admin-helpers.js";
import { insertBusiness } from "./benefits-helpers.js";
import { addStay, copyStayLink, exchange, publishedGuide } from "./guest-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { addAccess, providerCall, queryCounter } from "./provider-helpers.js";
import { createTestApp, PORTAL_URL } from "./test-app.js";

/**
 * Spec 030 US2 (T031; FR-010 to FR-015, SC-004): the panel's «Reservas». The role matrix's provider
 * rows, the booking link, the three lists and their counts, the answers, the first answer winning,
 * no answer after the booking's time, and the tab's count. Fictional houses and businesses in
 * Barbados (UTC−4 all year), where no other test file puts any.
 */
const TZ = "America/Barbados";
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const NUMBER = "12465550100";

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let codeId = "";
let code = "";
/** Asks the time and the people; closed on the weekday two days from now. */
let soda = "";
/** Another business of the network, with its own Caja. */
let other = "";
const who = {
  owner: "",
  cashier: "",
  cashierAccessId: "",
  otherCashier: "",
  host: "",
  staff: "",
  guest: "",
};

/** A date `offset` days from today in Barbados. */
const bbDate = (offset: number) =>
  addDays(new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()), offset);
const weekdayOf = (date: string) => WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]!;
const always = (except?: string) =>
  Object.fromEntries(
    WEEKDAYS.map((day) => [day, day === except ? [] : [{ open: "00:00", close: "23:59" }]]),
  );

async function enableBookings(businessId: string) {
  await db.query(
    `UPDATE business SET booking_enabled = true, booking_whatsapp = $2,
       booking_asks_time = true, booking_asks_party = true WHERE id = $1`,
    [businessId, NUMBER],
  );
}

/** A pending booking as the guest API saves it, straight in the database. */
async function aBooking(
  businessId = soda,
  options: { inHours?: number; note?: string | null } = {},
): Promise<string> {
  const at = new Date(Date.now() + (options.inHours ?? 24) * 60 * 60 * 1000);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO booking (business_id, code_id, local_date, local_time, party_size, note, language,
       answer_by, over_at)
     VALUES ($1, $2, $3, '19:00', 3, $4, 'es', $5, $5) RETURNING id`,
    [businessId, codeId, bbDate(1), options.note ?? null, at],
  );
  return rows[0]!.id;
}

/** Moves a booking's time into the past (the system may change the deadlines). */
async function pastItsTime(bookingId: string) {
  await db.query(
    `UPDATE booking SET answer_by = now() - interval '2 hours', over_at = now() - interval '1 hour'
     WHERE id = $1`,
    [bookingId],
  );
}

const tokenOf = (bookingId: string) =>
  ctx.app.get(BookingLinkService).urlFor(bookingId).split("/r/")[1]!;

const call = (
  cookie: string,
  method: "GET" | "POST",
  url: string,
  payload?: Record<string, unknown>,
) => (cookie ? providerCall(ctx, cookie, method, url, payload) : signedOut(method, url));

const signedOut = (method: "GET" | "POST", url: string) =>
  ctx.fastify.inject({ method, url: `/api/v1/provider${url}`, headers: { origin: PORTAL_URL } });

const bookingUrl = (bookingId: string, action = "", businessId = soda) =>
  `/businesses/${businessId}/bookings/${bookingId}${action ? `/${action}` : ""}`;

async function accessCookie(businessId: string, role: "owner" | "cashier", prefix: string) {
  const email = uniqueEmail(prefix);
  const accessId = await addAccess(db, businessId, email, role);
  return { accessId, cookie: await signIn(ctx, email) };
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "bookingsprov");
  const pin = { latitude: 13.1, longitude: -59.61 };
  const house = await publishedGuide(ctx, team, {
    name: "Casa Bridgetown",
    place: { country: "BB", timeZone: TZ, pin },
  });
  const stayId = await addStay(ctx, team, house.propertyId, -1, 4);
  const { rows } = await db.query<{ id: string; code: string }>(
    `SELECT id, code FROM benefit_code WHERE stay_id = $1`,
    [stayId],
  );
  codeId = rows[0]!.id;
  code = rows[0]!.code;
  soda = await insertBusiness(db, {
    name: "Fish Fry Oistins",
    country: "BB",
    ...pin,
    hours: always(weekdayOf(bbDate(2))),
  });
  await enableBookings(soda);
  other = await insertBusiness(db, { name: "Rum Shop Holetown", country: "BB", ...pin });
  who.owner = (await accessCookie(soda, "owner", "bkowner")).cookie;
  const cashier = await accessCookie(soda, "cashier", "bkcaja");
  who.cashier = cashier.cookie;
  who.cashierAccessId = cashier.accessId;
  who.otherCashier = (await accessCookie(other, "cashier", "bkotra")).cookie;
  who.host = team.owner.cookie;
  who.staff = (await staffAccount(ctx, db, { passkey: false })).cookie;
  const { token } = await copyStayLink(ctx, team, house.propertyId, stayId);
  who.guest = (await exchange(ctx, token)).cookie!;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("the role matrix's panel rows (SC-004)", () => {
  it("lets the owner and the Caja read and answer, and nobody else", async () => {
    const id = await aBooking();
    for (const cookie of [who.owner, who.cashier]) {
      expect(
        (await call(cookie, "GET", `/businesses/${soda}/bookings?view=answer`)).statusCode,
      ).toBe(200);
      expect((await call(cookie, "GET", bookingUrl(id))).statusCode).toBe(200);
    }
    const outsiders: [string, string, number][] = [
      ["access of another business", who.otherCashier, 404],
      ["host member", who.host, 404],
      ["staff", who.staff, 404],
      ["guest cookie", who.guest, 401],
      ["signed out", "", 401],
    ];
    for (const [name, cookie, status] of outsiders) {
      for (const [method, url] of [
        ["GET", `/businesses/${soda}/bookings?view=answer`],
        ["GET", bookingUrl(id)],
        ["POST", bookingUrl(id, "confirm")],
        ["POST", bookingUrl(id, "decline")],
      ] as const) {
        const response = await call(cookie, method, url);
        expect(response.statusCode, `${name} ${method} ${url}`).toBe(status);
      }
      const proposed = await call(cookie, "POST", bookingUrl(id, "propose"), {
        date: bbDate(1),
        time: "20:00",
      });
      expect(proposed.statusCode, `${name} propose`).toBe(status);
      const link = await call(cookie, "GET", `/booking-links/${tokenOf(id)}`);
      expect(link.statusCode, `${name} link`).toBe(status);
    }
    // An access of B asking for A's booking under its own business gets the same 404.
    expect((await call(who.otherCashier, "GET", bookingUrl(id, "", other))).statusCode).toBe(404);
    const { rows } = await db.query<{ status: string }>(
      `SELECT status FROM booking WHERE id = $1`,
      [id],
    );
    expect(rows[0]!.status).toBe("pending");
  });
});

describe("the booking link (research D1, D2)", () => {
  it("opens the booking for an access of its business", async () => {
    const id = await aBooking();
    const response = await call(who.cashier, "GET", `/booking-links/${tokenOf(id)}`);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json<ProviderBookingLink>()).toEqual({ businessId: soda, bookingId: id });
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("answers the same 404 to a bad token and to another business, then 429", async () => {
    const id = await aBooking();
    const token = tokenOf(id);
    const { cookie } = await accessCookie(other, "cashier", "bklink");
    const tampered = `${token.slice(0, -2)}${token.endsWith("AA") ? "BB" : "AA"}`;
    const bodies = [];
    for (const attempt of [tampered, "short", token]) {
      const response = await call(cookie, "GET", `/booking-links/${attempt}`);
      expect(response.statusCode, attempt).toBe(404);
      bodies.push(response.body);
    }
    expect(new Set(bodies).size).toBe(1);
    let last = 0;
    for (let i = 0; i < 30; i += 1) {
      last = (await call(cookie, "GET", `/booking-links/${tampered}`)).statusCode;
    }
    expect(last).toBe(429);
  });
});

describe("the three lists (data model, panel lists)", () => {
  it("lists to answer, upcoming and past without a purchase, with their counts", async () => {
    const business = await insertBusiness(db, {
      name: "Cou-Cou Corner",
      country: "BB",
      latitude: 13.1,
      longitude: -59.6,
      hours: always(),
    });
    await enableBookings(business);
    const { cookie } = await accessCookie(business, "cashier", "bklists");
    const later = await aBooking(business, { inHours: 30 });
    const sooner = await aBooking(business, { inHours: 5 });
    const confirmed = await aBooking(business, { inHours: 10 });
    const proposed = await aBooking(business, { inHours: 20 });
    const past = await aBooking(business, { inHours: 3 });
    const unanswered = await aBooking(business, { inHours: 4 });
    const answer = (id: string, action: string, payload?: Record<string, unknown>) =>
      call(cookie, "POST", bookingUrl(id, action, business), payload);
    expect((await answer(confirmed, "confirm")).statusCode).toBe(200);
    expect((await answer(past, "confirm")).statusCode).toBe(200);
    const proposal = await answer(proposed, "propose", { date: bbDate(1), time: "21:00" });
    expect(proposal.statusCode, proposal.body).toBe(200);
    await pastItsTime(past);
    await pastItsTime(unanswered);

    const list = async (view: string) =>
      (
        await call(cookie, "GET", `/businesses/${business}/bookings?view=${view}`)
      ).json<ProviderBookingList>();
    const toAnswer = await list("answer");
    expect(toAnswer.items.map((row) => row.id)).toEqual([sooner, later]);
    expect(toAnswer.counts).toEqual({ answer: 2, upcoming: 2, past: 1 });
    const upcoming = await list("upcoming");
    expect(upcoming.items.map((row) => row.id).sort()).toEqual([confirmed, proposed].sort());
    expect(upcoming.items.find((row) => row.id === proposed)?.proposal).toEqual({
      date: bbDate(1),
      time: "21:00",
    });
    const pastRows = (await list("past")).items;
    expect(pastRows).toEqual([
      expect.objectContaining({
        id: past,
        status: "confirmed",
        past: true,
        party: 3,
        time: "19:00",
      }),
    ]);
    // A row has no field for the guest, the stay or the house.
    expect(Object.keys(pastRows[0]!).sort()).toEqual(
      ["arrivedAt", "date", "id", "party", "past", "proposal", "status", "time"].sort(),
    );
    // The unanswered one is in no list, and reads as «Sin confirmar».
    const detail = await call(cookie, "GET", bookingUrl(unanswered, "", business));
    expect(detail.json<ProviderBookingView>()).toMatchObject({
      status: "unconfirmed",
      actions: [],
    });
  });

  it("reads a list in at most 3 queries beyond every panel route's, for 2 bookings and 200", async () => {
    const count = queryCounter(ctx);
    const baseline = await count(() =>
      call(who.cashier, "GET", bookingUrl("00000000-0000-4000-8000-000000000000")),
    );
    const used: number[] = [];
    for (const size of [2, 200]) {
      const business = await insertBusiness(db, {
        name: `Bajan Bites ${size}`,
        country: "BB",
        latitude: 13.1,
        longitude: -59.6,
        hours: always(),
      });
      const { cookie } = await accessCookie(business, "owner", `bkcount${size}`);
      await db.query(
        `INSERT INTO booking (business_id, code_id, local_date, language, answer_by, over_at)
         SELECT $1, $2, $3, 'es', now() + make_interval(hours => g), now() + make_interval(hours => g)
         FROM generate_series(1, $4) AS g`,
        [business, codeId, bbDate(1), size],
      );
      let body: ProviderBookingList | undefined;
      const queries = await count(async () => {
        const response = await call(cookie, "GET", `/businesses/${business}/bookings?view=answer`);
        body = response.json<ProviderBookingList>();
      });
      expect(body!.items).toHaveLength(size);
      // The baseline's one lookup aside, what every panel route runs: then the list and counts.
      expect(queries - (baseline - 1), `${size} bookings`).toBeLessThanOrEqual(3);
      used.push(queries);
    }
    expect(used[1]).toBe(used[0]);
  });
});

describe("answering (FR-013 to FR-015)", () => {
  it("confirms, stamping the access and the time, with the event", async () => {
    const id = await aBooking(soda, { note: "Mesa afuera" });
    const response = await call(who.cashier, "POST", bookingUrl(id, "confirm"));
    expect(response.statusCode, response.body).toBe(200);
    const view = response.json<ProviderBookingView>();
    expect(view).toMatchObject({
      id,
      status: "confirmed",
      note: "Mesa afuera",
      code,
      party: 3,
      time: "19:00",
      actions: [],
      asks: { time: true, party: true },
    });
    expect(view.answeredAt).not.toBeNull();
    expect(view.codeValidUntil).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // The page never carries the guest's name, the stay, the house or a link.
    for (const key of Object.keys(view)) {
      expect(key).not.toMatch(/name|stay|house|property|guide|link|phone|whatsapp/i);
    }
    const { rows } = await db.query<{ actor: string; access_id: string; answered_by: string }>(
      `SELECT e.actor, e.access_id, b.answered_by_access_id AS answered_by
       FROM booking_event e JOIN booking b ON b.id = e.booking_id
       WHERE e.booking_id = $1 AND e.to_status = 'confirmed'`,
      [id],
    );
    expect(rows).toEqual([
      { actor: "access", access_id: who.cashierAccessId, answered_by: who.cashierAccessId },
    ]);
  });

  it("proposes a time while the code is valid and the business is open", async () => {
    const id = await aBooking();
    const propose = (payload: Record<string, unknown>) =>
      call(who.owner, "POST", bookingUrl(id, "propose"), payload);
    // The code lasts to 30 days after checkout (ADR-0017): checkout is in 3 days.
    const outside = await propose({ date: bbDate(35), time: "20:00" });
    expect(outside.statusCode).toBe(409);
    expect(outside.json()).toMatchObject({
      code: "date_outside_code",
      lastDay: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    expect((await propose({ date: bbDate(2), time: "20:00" })).json()).toMatchObject({
      code: "closed_then",
    });
    const noTime = await propose({ date: bbDate(1) });
    expect(noTime.statusCode).toBe(422);
    expect(noTime.json()).toMatchObject({ fields: { time: ["required"] } });
    const ok = await propose({ date: bbDate(1), time: "20:30" });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json<ProviderBookingView>()).toMatchObject({
      status: "proposed",
      proposal: { date: bbDate(1), time: "20:30" },
      actions: [],
    });
    const { rows } = await db.query<{ answer_by: Date }>(
      `SELECT answer_by FROM booking WHERE id = $1`,
      [id],
    );
    // The proposal's time is the new deadline: 20:30 in Barbados (UTC−4).
    expect(rows[0]!.answer_by.toISOString()).toBe(`${addDays(bbDate(1), 1)}T00:30:00.000Z`);
  });

  it("declines with «No hay espacio»", async () => {
    const id = await aBooking();
    const response = await call(who.cashier, "POST", bookingUrl(id, "decline"));
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json<ProviderBookingView>()).toMatchObject({
      status: "declined",
      reason: "no_space",
    });
  });

  it("lets the first of two confirms win, and tells the second what happened", async () => {
    const id = await aBooking();
    const answers = await Promise.all([
      call(who.owner, "POST", bookingUrl(id, "confirm")),
      call(who.cashier, "POST", bookingUrl(id, "confirm")),
    ]);
    expect(answers.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    const refused = answers.find((response) => response.statusCode === 409)!;
    expect(refused.json()).toMatchObject({ code: "already_answered", current: "confirmed" });
    const declined = await call(who.owner, "POST", bookingUrl(id, "decline"));
    expect(declined.json()).toMatchObject({ code: "already_answered", current: "confirmed" });
    // A proposal on the answered booking says so before checking its date (past the code's).
    const proposed = await call(who.owner, "POST", bookingUrl(id, "propose"), {
      date: bbDate(35),
      time: "20:00",
    });
    expect(proposed.json()).toMatchObject({ code: "already_answered", current: "confirmed" });
    const { rows } = await db.query<{ n: string }>(
      `SELECT count(*) AS n FROM booking_event WHERE booking_id = $1 AND to_status = 'confirmed'`,
      [id],
    );
    expect(Number(rows[0]!.n)).toBe(1);
  });

  it("takes no answer once the booking's time has passed", async () => {
    const id = await aBooking();
    await pastItsTime(id);
    for (const action of ["confirm", "decline"]) {
      const response = await call(who.cashier, "POST", bookingUrl(id, action));
      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ code: "too_late" });
    }
    const proposed = await call(who.cashier, "POST", bookingUrl(id, "propose"), {
      date: bbDate(1),
      time: "21:00",
    });
    expect(proposed.json()).toMatchObject({ code: "too_late" });
    // Still too late once the worker's tick has made it unconfirmed, as the system does.
    await db.query(`UPDATE booking SET status = 'unconfirmed' WHERE id = $1`, [id]);
    for (const action of ["confirm", "decline"]) {
      const response = await call(who.cashier, "POST", bookingUrl(id, action));
      expect(response.json(), action).toMatchObject({ code: "too_late" });
    }
    const afterTick = await call(who.cashier, "POST", bookingUrl(id, "propose"), {
      date: bbDate(1),
      time: "21:00",
    });
    expect(afterTick.json()).toMatchObject({ code: "too_late" });
  });

  it("takes no answer from a business out of the network", async () => {
    const business = await insertBusiness(db, {
      name: "Bar Cerrado Speightstown",
      country: "BB",
      latitude: 13.2,
      longitude: -59.6,
      hours: always(),
    });
    await enableBookings(business);
    const { cookie } = await accessCookie(business, "owner", "bkout");
    const id = await aBooking(business);
    await db.query(`UPDATE business SET status = 'out', status_reason = 'Prueba' WHERE id = $1`, [
      business,
    ]);
    const response = await call(cookie, "POST", bookingUrl(id, "confirm", business));
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: "business_out" });
  });
});

describe("the «Reservas» tab (FR-010)", () => {
  it("counts the bookings to answer on the business, and says it takes bookings", async () => {
    const business = await insertBusiness(db, {
      name: "Roti Hut Bathsheba",
      country: "BB",
      latitude: 13.2,
      longitude: -59.5,
      hours: always(),
    });
    await enableBookings(business);
    const { cookie } = await accessCookie(business, "cashier", "bktab");
    await aBooking(business);
    await aBooking(business);
    await pastItsTime(await aBooking(business));
    const read = async (businessId: string, as: string) =>
      (await call(as, "GET", `/businesses/${businessId}`)).json<ProviderBusiness>();
    expect(await read(business, cookie)).toMatchObject({
      takesBookings: true,
      bookingsToAnswer: 2,
      hasBookings: true,
    });
    expect(await read(other, who.otherCashier)).toMatchObject({
      takesBookings: false,
      bookingsToAnswer: 0,
      hasBookings: false,
    });
    // Spec 039 review: with bookings off, the tab stays while its lists show a booking.
    await db.query(`UPDATE business SET booking_enabled = false WHERE id = $1`, [business]);
    expect(await read(business, cookie)).toMatchObject({
      takesBookings: false,
      bookingsToAnswer: 2,
      hasBookings: true,
    });
  });

  it("says a business with bookings off has none to see once they leave the lists (spec 039 review)", async () => {
    const business = await insertBusiness(db, {
      name: "Fish Fry Oistins",
      country: "BB",
      latitude: 13.1,
      longitude: -59.5,
      hours: always(),
    });
    await enableBookings(business);
    const { cookie } = await accessCookie(business, "owner", "bkoff");
    // Never answered and past its time: no list shows it.
    await pastItsTime(await aBooking(business));
    await db.query(`UPDATE business SET booking_enabled = false WHERE id = $1`, [business]);
    const read = (await call(cookie, "GET", `/businesses/${business}`)).json<ProviderBusiness>();
    expect(read).toMatchObject({ takesBookings: false, bookingsToAnswer: 0, hasBookings: false });
  });
});
