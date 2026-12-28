import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  GuestBenefitsBusiness,
  GuestBookingCreated,
  GuestBookingView,
} from "@guidesk/contracts";
import { addDays } from "@guidesk/domain";
import { BookingLinkService } from "../../src/bookings/link.service.js";
import { insertBusiness, liveCode } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import {
  addStay,
  copyStayLink,
  crDate,
  exchange,
  guest,
  houseSession,
  publishedGuide,
  type PublishedGuide,
} from "./guest-helpers.js";
import { captureLogs, seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { addAccess, providerCall, queryCounter } from "./provider-helpers.js";
import { GUIDE_URL, createTestApp } from "./test-app.js";

/**
 * A guest books through WhatsApp (spec 030 US1, T019, contracts/bookings-api.md): the create rows
 * of the role matrix, the contract's check order and codes, repeats, the form post's redirects,
 * and what never leaves the API. Then the stay's list and the guest's answers (US3, T042, T047). Fictional data in Jamaica, a country no other test file uses
 * (the files share one database). Jamaica is UTC−5 all year.
 */
const TZ = "America/Jamaica";
const URL = "/api/v1/guest/bookings";
const NUMBER = "18765550100";
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house: PublishedGuide;
let otherHouse: PublishedGuide;
/** Asks the time and the people; open every day from 00:00 to 23:59. */
let withTime: string;
/** Asks neither; closed on tomorrow's weekday. */
let dateOnly: string;
let bookingsOff: string;
let outBusiness: string;
let otherCountry: string;

/** A date `offset` days from today in Jamaica. */
const jmDate = (offset: number) =>
  addDays(new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()), offset);
const weekdayOf = (date: string) => WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]!;
const always = (except?: string) =>
  Object.fromEntries(
    WEEKDAYS.map((day) => [day, day === except ? [] : [{ open: "00:00", close: "23:59" }]]),
  );

/** A stay from yesterday for four nights, its stay-link cookie and its code. */
async function stayCookie(target = house): Promise<{ stayId: string; cookie: string }> {
  const stayId = await addStay(ctx, team, target.propertyId, -1, 4);
  const { token } = await copyStayLink(ctx, team, target.propertyId, stayId);
  return { stayId, cookie: (await exchange(ctx, token)).cookie! };
}

const book = (
  cookie: string | undefined,
  body: Record<string, unknown> = {},
  headers: Record<string, string> = {},
) =>
  guest(ctx, "POST", `${URL}?lang=es`, {
    ...(cookie ? { cookie } : {}),
    headers,
    payload: {
      publicId: house.publicId,
      businessId: withTime,
      date: jmDate(1),
      time: "12:00",
      party: 2,
      ...body,
    },
  });

const formPost = (cookie: string, fields: Record<string, string>, url = `${URL}?lang=es`) =>
  ctx.fastify.inject({
    method: "POST",
    url,
    headers: {
      origin: GUIDE_URL,
      "x-forwarded-for": `10.30.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
      cookie,
      "content-type": "application/x-www-form-urlencoded",
    },
    payload: new URLSearchParams(fields).toString(),
  });

const codeOf = (response: { json: () => unknown }) => (response.json() as { code: string }).code;

async function bookingCount(businessId: string): Promise<number> {
  const { rows } = await db.query<{ n: string }>(
    `SELECT count(*) AS n FROM booking WHERE business_id = $1`,
    [businessId],
  );
  return Number(rows[0]!.n);
}

async function enableBookings(businessId: string, asks: { time: boolean; party: boolean }) {
  await db.query(
    `UPDATE business SET booking_enabled = true, booking_whatsapp = $2,
       booking_asks_time = $3, booking_asks_party = $4 WHERE id = $1`,
    [businessId, NUMBER, asks.time, asks.party],
  );
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "bookingsguest");
  const pin = { latitude: 18.01, longitude: -76.8 };
  house = await publishedGuide(ctx, team, {
    name: "Casa Kingston",
    place: { country: "JM", timeZone: TZ, pin },
  });
  otherHouse = await publishedGuide(ctx, team, {
    name: "Casa Ocho Ríos",
    place: { country: "JM", timeZone: TZ, pin: { latitude: 18.4, longitude: -77.1 } },
  });
  withTime = await insertBusiness(db, { name: "Jerk Hut", country: "JM", ...pin, hours: always() });
  await enableBookings(withTime, { time: true, party: true });
  dateOnly = await insertBusiness(db, {
    name: "Blue Mountain Tours",
    category: "tours",
    country: "JM",
    ...pin,
    hours: always(weekdayOf(jmDate(1))),
  });
  await enableBookings(dateOnly, { time: false, party: false });
  bookingsOff = await insertBusiness(db, { name: "Soda Port Royal", country: "JM", ...pin });
  outBusiness = await insertBusiness(db, {
    name: "Café Cerrado",
    country: "JM",
    ...pin,
    hours: always(),
  });
  await enableBookings(outBusiness, { time: true, party: true });
  await db.query(`UPDATE business SET status = 'out', status_reason = 'Prueba' WHERE id = $1`, [
    outBusiness,
  ]);
  otherCountry = await insertBusiness(db, {
    name: "Bar Habana",
    country: "CU",
    latitude: 23.1,
    longitude: -82.4,
    hours: always(),
  });
  await enableBookings(otherCountry, { time: true, party: true });
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("the business detail (T025)", () => {
  it("says what the form asks, null when bookings are off, and never the number", async () => {
    const detail = async (businessId: string) => {
      const response = await guest(
        ctx,
        "GET",
        `/api/v1/guest/guides/${house.publicId}/benefits/businesses/${businessId}`,
        { cookie: await houseSession(ctx, team, db, house.publicId) },
      );
      expect(response.statusCode, response.body).toBe(200);
      expect(response.body).not.toContain(NUMBER);
      return response.json() as GuestBenefitsBusiness;
    };
    expect((await detail(withTime)).booking).toEqual({
      asksTime: true,
      asksParty: true,
      timeZone: TZ,
    });
    expect((await detail(dateOnly)).booking).toEqual({
      asksTime: false,
      asksParty: false,
      timeZone: TZ,
    });
    expect((await detail(bookingsOff)).booking).toBeNull();
  });
});

describe("POST /api/v1/guest/bookings (FR-004 to FR-010)", () => {
  it("saves a pending booking and answers the wa.me link with the message", async () => {
    const { stayId, cookie } = await stayCookie();
    const code = await liveCode(db, stayId);
    const response = await book(cookie, { note: "  Mesa junto a la ventana  " });
    expect(response.statusCode, response.body).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    const { booking, whatsappUrl } = response.json() as GuestBookingCreated;
    expect(booking).toMatchObject({
      businessId: withTime,
      businessName: "Jerk Hut",
      date: jmDate(1),
      time: "12:00",
      party: 2,
      status: "pending",
      reason: null,
      proposal: null,
      actions: ["cancel"],
    });

    const url = new globalThis.URL(whatsappUrl);
    expect(`${url.origin}${url.pathname}`).toBe(`https://wa.me/${NUMBER}`);
    const text = url.searchParams.get("text")!;
    expect(text).toContain("Hola, Jerk Hut. Quiero reservar con Guidesk Benefits.");
    expect(text).toContain("Hora: 12:00");
    expect(text).toContain("Personas: 2");
    expect(text).toContain("Nota: Mesa junto a la ventana");
    expect(text).toContain(`Código: ${code}`);
    expect(text).not.toContain("/g/");
    expect(text).not.toContain(house.publicId);
    // The link in the message resolves to this booking, for the business only (research D1).
    const token = /\/r\/([A-Za-z0-9_-]{43})/.exec(text)![1]!;
    expect(ctx.app.get(BookingLinkService).bookingIdOf(token)).toBe(booking.id);

    const { rows } = await db.query<{
      status: string;
      language: string;
      note: string;
      stay_id: string;
      answer_by: Date;
      over_at: Date;
    }>(
      `SELECT b.status, b.language, b.note, c.stay_id, b.answer_by, b.over_at
       FROM booking b JOIN benefit_code c ON c.id = b.code_id WHERE b.id = $1`,
      [booking.id],
    );
    expect(rows[0]).toMatchObject({
      status: "pending",
      language: "es",
      note: "Mesa junto a la ventana",
      stay_id: stayId,
    });
    expect(rows[0]!.answer_by.getTime()).toBe(rows[0]!.over_at.getTime());
    const events = await db.query<{ actor: string; to_status: string }>(
      `SELECT actor, to_status FROM booking_event WHERE booking_id = $1`,
      [booking.id],
    );
    expect(events.rows).toEqual([{ actor: "guest", to_status: "pending" }]);
  });

  it("answers a repeat within 60 seconds with the same booking and link (D11)", async () => {
    const { cookie } = await stayCookie();
    const first = await book(cookie, { note: "Cumpleaños" });
    expect(first.statusCode, first.body).toBe(201);
    const before = await bookingCount(withTime);
    const again = await book(cookie, { note: "Cumpleaños" });
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json()).toEqual(first.json());
    expect(await bookingCount(withTime)).toBe(before);
    // Another note is another booking.
    expect((await book(cookie, { note: "Aniversario" })).statusCode).toBe(201);
  });

  it("books a date-only business with no time and no people", async () => {
    const { cookie } = await stayCookie();
    const response = await book(cookie, {
      businessId: dateOnly,
      date: jmDate(2),
      time: undefined,
      party: undefined,
    });
    expect(response.statusCode, response.body).toBe(201);
    const { booking, whatsappUrl } = response.json() as GuestBookingCreated;
    expect(booking).toMatchObject({ time: null, party: null, status: "pending" });
    const text = new globalThis.URL(whatsappUrl).searchParams.get("text")!;
    expect(text).not.toContain("Hora:");
    expect(text).not.toContain("Personas:");
  });

  it("follows the role matrix for creating (AC-SEC-003)", async () => {
    const before = await bookingCount(withTime);
    // The property link carries no stay session, and neither does a host's portal cookie.
    const propertyLink = await book(undefined);
    expect(propertyLink.statusCode).toBe(401);
    expect(codeOf(propertyLink)).toBe("no_session");
    const host = await book(team.owner.cookie);
    expect(host.statusCode).toBe(401);
    expect(codeOf(host)).toBe("no_session");
    // A stay link of another house is not this guide's.
    const { cookie: otherCookie } = await stayCookie(otherHouse);
    const other = await book(otherCookie);
    expect(other.statusCode).toBe(403);
    expect(codeOf(other)).toBe("not_stay_link");
    expect(await bookingCount(withTime)).toBe(before);
  });

  it("refuses another site's origin before anything else", async () => {
    const { cookie } = await stayCookie();
    const response = await book(cookie, {}, { origin: "https://evil.example" });
    expect(response.statusCode).toBe(403);
    expect(codeOf(response)).toBe("forbidden");
  });

  it("checks in the contract's order: session, business, code, then the date", async () => {
    // No session wins over an unknown business.
    const unknown = randomUUID();
    expect(codeOf(await book(undefined, { businessId: unknown }))).toBe("no_session");
    const { stayId, cookie } = await stayCookie();
    // An unknown business wins over a code that no longer works. Since a code lasts as long as the
    // session's Benefits (ADR-0017), a revoked code on a working stay is that case here.
    await db.query(`UPDATE benefit_code SET revoked_at = now() WHERE stay_id = $1`, [stayId]);
    const notFound = await book(cookie, { businessId: unknown });
    expect(notFound.statusCode).toBe(404);
    // A code that no longer works wins over a date outside it.
    const ended = await book(cookie, { date: jmDate(-1) });
    expect(ended.statusCode).toBe(409);
    expect(codeOf(ended)).toBe("code_not_valid");
    // Past the 30th day after checkout the session's Benefits end first.
    await db.query(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
      crDate(-35),
      crDate(-31),
      stayId,
    ]);
    expect(codeOf(await book(cookie, { businessId: unknown }))).toBe("not_stay_link");
  });

  it("books from today before arrival too, up to 30 days after checkout (ADR-0017)", async () => {
    const stayId = await addStay(ctx, team, house.propertyId, 6, 3);
    const { token } = await copyStayLink(ctx, team, house.propertyId, stayId);
    const cookie = (await exchange(ctx, token)).cookie!;
    // Tomorrow is before the check-in day, and the code already works.
    const early = await book(cookie, { date: jmDate(1) });
    expect(early.statusCode, early.body).toBe(201);
    const outside = await book(cookie, { date: addDays(crDate(39), 1) });
    expect(outside.statusCode).toBe(409);
    expect(outside.json()).toMatchObject({ code: "date_outside_code", lastDay: crDate(39) });
  });

  it("answers 404 for a business the guest can't book", async () => {
    const { cookie } = await stayCookie();
    for (const businessId of [bookingsOff, outBusiness, otherCountry, randomUUID()]) {
      const response = await book(cookie, { businessId });
      expect(response.statusCode, businessId).toBe(404);
      expect(codeOf(response)).toBe("not_found");
    }
  });

  it("names each date and time refusal", async () => {
    const { cookie } = await stayCookie();
    const cases: [Record<string, unknown>, string][] = [
      [{ date: jmDate(-1) }, "date_outside_code"],
      [{ date: addDays(crDate(33), 1) }, "date_outside_code"],
      [{ time: "12:07" }, "closed_then"],
      [{ businessId: dateOnly, date: jmDate(1), time: undefined, party: undefined }, "closed_then"],
      [{ date: jmDate(0), time: "00:00" }, "too_soon"],
      [{ businessId: dateOnly, date: jmDate(0), time: undefined, party: undefined }, "too_soon"],
    ];
    for (const [body, code] of cases) {
      const response = await book(cookie, body);
      expect(response.statusCode, JSON.stringify(body)).toBe(409);
      expect(codeOf(response), JSON.stringify(body)).toBe(code);
    }
    const outside = await book(cookie, { date: jmDate(-1) });
    // ADR-0017: from today to the code's last day, 30 days after checkout.
    expect((outside.json() as { lastDay: string }).lastDay).toBe(crDate(33));
  });

  it("names each body error with 422", async () => {
    const { cookie } = await stayCookie();
    const cases: [Record<string, unknown>, string, string | null][] = [
      [{ time: undefined }, "time", "required"],
      [{ party: undefined }, "party", "required"],
      [{ businessId: dateOnly, date: jmDate(2), party: undefined }, "time", "not_asked"],
      [{ businessId: dateOnly, date: jmDate(2), time: undefined }, "party", "not_asked"],
      [{ party: 21 }, "party", null],
      [{ note: "x".repeat(301) }, "note", null],
      // V-05: no NUL for PostgreSQL to refuse with a 500, no bidi override in the WhatsApp text.
      [{ note: "a\u0000b" }, "note", "unsafe_characters"],
      [{ note: "Mesa \u202eafuera" }, "note", "unsafe_characters"],
      [{ date: "2026-02-30" }, "date", null],
      [{ stayId: randomUUID() }, "_", null],
    ];
    for (const [body, field, message] of cases) {
      const response = await book(cookie, body);
      expect(response.statusCode, JSON.stringify(body)).toBe(422);
      const fields = (response.json() as { fields: Record<string, string[]> }).fields;
      if (message) expect(fields[field]).toEqual([message]);
      else expect(Object.keys(fields).length).toBeGreaterThan(0);
    }
    // Both asked fields left out: one answer names both.
    const both = await book(cookie, { time: undefined, party: undefined });
    expect((both.json() as { fields: Record<string, string[]> }).fields).toEqual({
      time: ["required"],
      party: ["required"],
    });
  });

  it("allows ten bookings per stay an hour, then answers 429", async () => {
    const { cookie } = await stayCookie();
    for (let i = 0; i < 10; i++) {
      const response = await book(cookie, { note: `Reserva ${i}` });
      expect(response.statusCode, response.body).toBe(201);
    }
    const limited = await book(cookie, { note: "Una más" });
    expect(limited.statusCode).toBe(429);
    expect(codeOf(limited)).toBe("rate_limited");
  });

  it("keeps the note and the code out of the logs (D15)", async () => {
    const { stayId, cookie } = await stayCookie();
    const code = (await liveCode(db, stayId))!;
    const note = "Alergia al maní 7733";
    const logs = captureLogs();
    try {
      expect((await book(cookie, { note })).statusCode).toBe(201);
      expect((await book(cookie, { note, date: jmDate(-1) })).statusCode).toBe(409);
    } finally {
      logs.stop();
    }
    logs.expectNoSecrets([note, code]);
  });

  it("runs a fixed number of queries", async () => {
    const { cookie } = await stayCookie();
    const count = queryCounter(ctx);
    const created = await count(async () => {
      expect((await book(cookie, { note: "Contar" })).statusCode).toBe(201);
    });
    const stopped = await count(async () => {
      expect((await book(cookie, { businessId: randomUUID() })).statusCode).toBe(404);
    });
    // The booking itself: the code, the lock, the repeat check and the insert.
    expect(created - stopped).toBeLessThanOrEqual(4);
    expect(created).toBeLessThanOrEqual(14);
  });
});

describe("the page without script (research D3)", () => {
  it("answers 303 to wa.me on success and 303 to the page with the error code", async () => {
    const { cookie } = await stayCookie();
    const fields = {
      publicId: house.publicId,
      businessId: withTime,
      date: jmDate(1),
      time: "13:30",
      party: "3",
      note: "",
    };
    const ok = await formPost(cookie, fields);
    expect(ok.statusCode, ok.body).toBe(303);
    expect(ok.headers.location).toMatch(new RegExp(`^https://wa\\.me/${NUMBER}\\?text=`));
    expect(decodeURIComponent(String(ok.headers.location))).not.toContain("Nota:");

    const refused = await formPost(cookie, { ...fields, date: jmDate(-1) });
    expect(refused.statusCode).toBe(303);
    expect(refused.headers.location).toBe(
      `/g/${house.publicId}/es/benefits/${withTime}/book?error=date_outside_code&until=${crDate(33)}`,
    );
    const english = await formPost(cookie, { ...fields, time: "12:07" }, `${URL}?lang=en`);
    expect(english.headers.location).toBe(
      `/g/${house.publicId}/en/benefits/${withTime}/book?error=closed_then`,
    );
    // Refused before the route runs (a bad language here, the address limit likewise): the page,
    // in Spanish.
    const badLanguage = await formPost(cookie, fields, `${URL}?lang=fr`);
    expect(badLanguage.statusCode).toBe(303);
    expect(badLanguage.headers.location).toBe(
      `/g/${house.publicId}/es/benefits/${withTime}/book?error=validation_failed`,
    );
    // A line break from the form's textarea reaches WhatsApp as one.
    const twoLines = await formPost(cookie, { ...fields, time: "14:00", note: "Mesa\r\nafuera" });
    expect(decodeURIComponent(String(twoLines.headers.location))).toContain("Mesa\nafuera");
    // Without the page's ids there is no page to go back to.
    const tampered = await formPost(cookie, { ...fields, publicId: "../../x" });
    expect(tampered.statusCode).toBe(422);
  });

  it("answers 415 to a form post on any other route", async () => {
    const { cookie } = await stayCookie();
    const response = await formPost(
      cookie,
      { publicId: house.publicId },
      "/api/v1/guest/benefits/missing-purchases",
    );
    expect(response.statusCode).toBe(415);
    expect(codeOf(response)).toBe("unsupported_media_type");
  });
});

describe("the stay's bookings and the guest's answers (US3, T042, T047)", () => {
  let owner = "";

  beforeAll(async () => {
    const email = uniqueEmail("bkguestowner");
    await addAccess(db, withTime, email, "owner");
    owner = await signIn(ctx, email);
  });

  const listOf = (cookie?: string, publicId = house.publicId) =>
    guest(ctx, "GET", `${URL}?publicId=${publicId}`, cookie ? { cookie } : {});
  const act = (cookie: string | undefined, bookingId: string, action: string) =>
    guest(ctx, "POST", `${URL}/${bookingId}/${action}`, {
      ...(cookie ? { cookie } : {}),
      payload: { publicId: house.publicId },
    });
  /** The business's answer, through the panel's API. */
  const answer = (bookingId: string, action: string, payload?: Record<string, unknown>) =>
    providerCall(
      ctx,
      owner,
      "POST",
      `/businesses/${withTime}/bookings/${bookingId}/${action}`,
      payload,
    );
  /** A pending booking tomorrow at `time`, through the guest API. */
  const made = async (cookie: string, time: string) => {
    const response = await book(cookie, { time });
    expect(response.statusCode, response.body).toBe(201);
    return (response.json() as GuestBookingCreated).booking.id;
  };
  const pastItsTime = (bookingId: string) =>
    db.query(
      `UPDATE booking SET answer_by = now() - interval '2 hours', over_at = now() - interval '1 hour'
       WHERE id = $1`,
      [bookingId],
    );
  const deadlinesOf = async (bookingId: string) =>
    (
      await db.query<{ answer_by: Date; over_at: Date }>(
        `SELECT answer_by, over_at FROM booking WHERE id = $1`,
        [bookingId],
      )
    ).rows[0]!;

  it("lists only the stay's bookings, newest first (FR-016)", async () => {
    const { cookie } = await stayCookie();
    const first = await made(cookie, "13:00");
    const second = await made(cookie, "13:15");
    const { cookie: otherStay } = await stayCookie();
    await made(otherStay, "13:30");
    const response = await listOf(cookie);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const items = response.json() as GuestBookingView[];
    expect(items.map((row) => row.id)).toEqual([second, first]);
    expect(items[0]).toMatchObject({
      businessId: withTime,
      businessName: "Jerk Hut",
      date: jmDate(1),
      time: "13:15",
      party: 2,
      status: "pending",
      actions: ["cancel"],
    });
    expect(response.body).not.toContain(NUMBER);
  });

  it("follows the role matrix for the list and the answers (AC-SEC-003)", async () => {
    const { cookie } = await stayCookie();
    const id = await made(cookie, "14:00");
    // The property link carries no stay session, nor do a host's or a business's portal cookies.
    for (const caller of [undefined, team.owner.cookie, owner]) {
      for (const response of [await listOf(caller), await act(caller, id, "cancel")]) {
        expect(response.statusCode).toBe(401);
        expect(codeOf(response)).toBe("no_session");
      }
    }
    // A stay link of another house is not this guide's.
    const { cookie: otherHouseCookie } = await stayCookie(otherHouse);
    for (const response of [
      await listOf(otherHouseCookie),
      await act(otherHouseCookie, id, "cancel"),
    ]) {
      expect(response.statusCode).toBe(403);
      expect(codeOf(response)).toBe("not_stay_link");
    }
    // Another stay of the same house sees nothing of it.
    const { cookie: sameHouse } = await stayCookie();
    expect((await listOf(sameHouse)).json()).toEqual([]);
    expect((await act(sameHouse, id, "cancel")).statusCode).toBe(404);
    // Only the three answers exist, on a booking id.
    expect((await act(cookie, id, "confirm")).statusCode).toBe(404);
    expect((await act(cookie, "not-a-booking", "cancel")).statusCode).toBe(404);
    expect((await act(cookie, randomUUID(), "cancel")).statusCode).toBe(404);
    const [mine] = (await listOf(cookie)).json() as GuestBookingView[];
    expect(mine).toMatchObject({ id, status: "pending" });
  });

  it("shows every guest-facing status, a decline with its reason (FR-017)", async () => {
    const { cookie } = await stayCookie();
    const pending = await made(cookie, "15:00");
    const confirmed = await made(cookie, "15:15");
    const proposed = await made(cookie, "15:30");
    const declined = await made(cookie, "15:45");
    const lapsed = await made(cookie, "16:00");
    const unconfirmed = await made(cookie, "16:15");
    const past = await made(cookie, "16:30");
    const cancelled = await made(cookie, "16:45");
    expect((await answer(confirmed, "confirm")).statusCode).toBe(200);
    expect((await answer(past, "confirm")).statusCode).toBe(200);
    const proposal = await answer(proposed, "propose", { date: jmDate(2), time: "19:00" });
    expect(proposal.statusCode, proposal.body).toBe(200);
    expect((await answer(declined, "decline")).statusCode).toBe(200);
    await pastItsTime(lapsed);
    await pastItsTime(past);
    // The tick's move, and the cancel of a code revoked, as the system makes them.
    await db.query(`UPDATE booking SET status = 'unconfirmed' WHERE id = $1`, [unconfirmed]);
    await db.query(
      `UPDATE booking SET status = 'cancelled', reason = 'stay_changed' WHERE id = $1`,
      [cancelled],
    );
    const items = new Map(
      ((await listOf(cookie)).json() as GuestBookingView[]).map((row) => [row.id, row]),
    );
    expect(items.get(pending)).toMatchObject({
      status: "pending",
      reason: null,
      actions: ["cancel"],
    });
    expect(items.get(confirmed)).toMatchObject({ status: "confirmed", actions: ["cancel"] });
    expect(items.get(proposed)).toMatchObject({
      status: "proposed",
      date: jmDate(1),
      time: "15:30",
      proposal: { date: jmDate(2), time: "19:00" },
      actions: ["accept", "decline", "cancel"],
    });
    expect(items.get(declined)).toMatchObject({
      status: "declined",
      reason: "no_space",
      actions: [],
    });
    // Past its time before an answer, whether or not the tick has moved it yet.
    expect(items.get(lapsed)).toMatchObject({ status: "unconfirmed", actions: [] });
    expect(items.get(unconfirmed)).toMatchObject({ status: "unconfirmed", actions: [] });
    expect(items.get(past)).toMatchObject({ status: "past", actions: [] });
    expect(items.get(cancelled)).toMatchObject({
      status: "cancelled",
      reason: "stay_changed",
      actions: [],
    });
    // «Fuiste» needs a purchase tied to the booking: bookings-after.test.ts (US4).
  });

  it("accepts a proposal at its date and time, keeping the proposal's deadlines (FR-018)", async () => {
    const { cookie } = await stayCookie();
    const id = await made(cookie, "17:00");
    expect((await answer(id, "propose", { date: jmDate(2), time: "20:30" })).statusCode).toBe(200);
    const deadlines = await deadlinesOf(id);
    const accepted = await act(cookie, id, "accept");
    expect(accepted.statusCode, accepted.body).toBe(200);
    expect(accepted.headers["cache-control"]).toBe("no-store");
    expect(accepted.json()).toMatchObject({
      status: "confirmed",
      date: jmDate(2),
      time: "20:30",
      proposal: null,
      actions: ["cancel"],
    });
    expect(await deadlinesOf(id)).toEqual(deadlines);
    // The business sees it confirmed at that time, and the log names the guest.
    const panel = await providerCall(ctx, owner, "GET", `/businesses/${withTime}/bookings/${id}`);
    expect(panel.json()).toMatchObject({ status: "confirmed", date: jmDate(2), time: "20:30" });
    const { rows } = await db.query<{ to_status: string; actor: string }>(
      `SELECT to_status, actor FROM booking_event WHERE booking_id = $1 ORDER BY at, id`,
      [id],
    );
    expect(rows.map((row) => [row.to_status, row.actor])).toEqual([
      ["pending", "guest"],
      ["proposed", "access"],
      ["confirmed", "guest"],
    ]);
    // A second tap says what the guest now sees.
    const again = await act(cookie, id, "accept");
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ code: "already_answered", current: "confirmed" });
  });

  it("declines a proposal as cancelled by the guest (FR-018)", async () => {
    const { cookie } = await stayCookie();
    const id = await made(cookie, "17:15");
    expect((await answer(id, "propose", { date: jmDate(2), time: "21:00" })).statusCode).toBe(200);
    const declined = await act(cookie, id, "decline");
    expect(declined.statusCode, declined.body).toBe(200);
    expect(declined.json()).toMatchObject({
      status: "cancelled",
      reason: "guest",
      date: jmDate(1),
      proposal: null,
      actions: [],
    });
    const panel = await providerCall(ctx, owner, "GET", `/businesses/${withTime}/bookings/${id}`);
    expect(panel.json()).toMatchObject({ status: "cancelled", reason: "guest" });
  });

  it("cancels a pending or confirmed booking before its time, not after (FR-019)", async () => {
    const { cookie } = await stayCookie();
    const pending = await made(cookie, "18:00");
    const confirmed = await made(cookie, "18:15");
    const late = await made(cookie, "18:30");
    expect((await answer(confirmed, "confirm")).statusCode).toBe(200);
    expect((await answer(late, "confirm")).statusCode).toBe(200);
    await pastItsTime(late);
    for (const id of [pending, confirmed]) {
      const cancelled = await act(cookie, id, "cancel");
      expect(cancelled.statusCode, cancelled.body).toBe(200);
      expect(cancelled.json()).toMatchObject({ status: "cancelled", reason: "guest", actions: [] });
    }
    const tooLate = await act(cookie, late, "cancel");
    expect(tooLate.statusCode).toBe(409);
    expect(codeOf(tooLate)).toBe("too_late");
    // The business can't confirm what the guest cancelled.
    const confirm = await answer(pending, "confirm");
    expect(confirm.json()).toMatchObject({ code: "already_answered", current: "cancelled" });
  });

  it("lets the first move win: the business's, the tick's, or one of two taps (409)", async () => {
    const { cookie } = await stayCookie();
    const answered = await made(cookie, "19:00");
    expect((await answer(answered, "decline")).statusCode).toBe(200);
    const afterDecline = await act(cookie, answered, "cancel");
    expect(afterDecline.json()).toMatchObject({ code: "already_answered", current: "declined" });
    // A proposal past its time is too late to accept, before and after the tick moves it.
    const lapsed = await made(cookie, "19:15");
    expect((await answer(lapsed, "propose", { date: jmDate(2), time: "18:00" })).statusCode).toBe(
      200,
    );
    await pastItsTime(lapsed);
    expect(codeOf(await act(cookie, lapsed, "accept"))).toBe("too_late");
    await db.query(`UPDATE booking SET status = 'unconfirmed' WHERE id = $1`, [lapsed]);
    expect(codeOf(await act(cookie, lapsed, "accept"))).toBe("too_late");
    // Two taps at once: one moves the booking, the other is told what happened.
    const raced = await made(cookie, "19:30");
    expect((await answer(raced, "propose", { date: jmDate(2), time: "18:30" })).statusCode).toBe(
      200,
    );
    const taps = await Promise.all([act(cookie, raced, "accept"), act(cookie, raced, "decline")]);
    expect(taps.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    const { rows } = await db.query<{ n: string }>(
      `SELECT count(*) AS n FROM booking_event WHERE booking_id = $1 AND actor = 'guest'`,
      [raced],
    );
    expect(Number(rows[0]!.n)).toBe(2);
  });
});
