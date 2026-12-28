import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { GuestGuide, ReservationExchangeResponse, ShareOverview } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import {
  addStay,
  copyStayLink,
  crDate,
  guest,
  guideApi,
  publishedGuide,
  staySession,
  type PublishedGuide,
} from "./guest-helpers.js";
import { insertFeed, insertStay, seedTeam, wsApi, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 040 Part H (design D2): the house link with Airbnb's confirmation code opens the stay's
 * guide; without a working stay session the house link shows the house only, and no shared cache
 * keeps a response that depends on the session.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house: PublishedGuide;
let neighbour: PublishedGuide;
let noFeed: PublishedGuide;
let feedId: string;

/** Fictional Airbnb codes: HM and eight letters or digits. */
const CODE = "HMTEST4821";

const lookup = (
  publicId: string,
  reference: string,
  options: { cookie?: string; ip?: string } = {},
) =>
  guest(ctx, "POST", "/api/v1/guest/stay-sessions/reservation", {
    payload: { publicId, reference },
    ...(options.cookie ? { cookie: options.cookie } : {}),
    ...(options.ip ? { headers: { "x-forwarded-for": options.ip } } : {}),
  });

const cookieOf = (response: Awaited<ReturnType<typeof lookup>>) => {
  const raw = response.headers["set-cookie"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value ? value.split(";")[0]! : null;
};

const guideFor = async (publicId: string, cookie?: string) => {
  const response = await guest(ctx, "GET", `/api/v1/guest/guides/${publicId}`, {
    ...(cookie ? { cookie } : {}),
  });
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as GuestGuide;
};

/** An Airbnb stay from the calendar with that reference, as the feed reader stores it. */
const airbnbStay = async (
  guide: PublishedGuide,
  reference: string,
  offset = 0,
  extra: { status?: "active" | "cancelled" | "hidden"; mayBeBlock?: boolean } = {},
) => {
  const stayId = await insertStay(db, team.workspaceId, guide.propertyId, {
    source: "ical",
    calendarFeedId: feedId,
    checkInDate: crDate(offset),
    checkoutDate: crDate(offset + 3),
    channel: "Airbnb",
    ...extra,
  });
  await db.query(`UPDATE stay SET booking_reference = $1 WHERE id = $2`, [reference, stayId]);
  return stayId;
};

const refreshJobs = async (propertyId: string) =>
  (
    await db.query<{ data: Record<string, unknown> }>(
      `SELECT j.data FROM pgboss.job j JOIN calendar_feed f ON f.id::text = j.data->>'feedId'
        WHERE j.name = 'calendar.refresh' AND f.property_id = $1`,
      [propertyId],
    )
  ).rows;

beforeAll(async () => {
  // Three houses: a fixed count keeps the second-factor threshold out of the way.
  ctx = await createTestApp(inject("databaseUrl"), {}, { propertyCount: 1 });
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "reservationlink");
  await db.query(`UPDATE workspace SET extra_property_plan = 'business' WHERE id = $1`, [
    team.workspaceId,
  ]);
  house = await publishedGuide(ctx, team, { name: "Casa Reserva" });
  neighbour = await publishedGuide(ctx, team, { name: "Casa Vecina" });
  noFeed = await publishedGuide(ctx, team, { name: "Casa Sin Calendario" });
  feedId = await insertFeed(db, team.workspaceId, house.propertyId, { channel: "airbnb" });
  await insertFeed(db, team.workspaceId, neighbour.propertyId, { channel: "airbnb" });
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("the house link without a stay session (FR-H05, FR-H06)", () => {
  it("gives only the house's name, cover, zone, languages and Emergencias", async () => {
    const guide = await guideFor(house.publicId);
    expect(guide.access).toBe("house");
    expect(guide.propertyName).toBe("Casa Reserva");
    expect(guide.sections.every((section) => section.kind === "emergency")).toBe(true);
    expect(guide).toMatchObject({
      blocks: [],
      lockedFields: [],
      wifi: { network: null, fieldId: null, password: null },
      checkIn: { rows: [], note: null, stepsSectionId: null },
      address: null,
      map: null,
      benefits: null,
      extras: { visible: false },
      facts: { checkInTime: null, checkoutTime: null, maxGuests: null, address: null },
    });
    expect(guide.contact.email).toBeNull();
  });

  it("refuses extras, Benefits and the chat, with the same answer as an unknown house", async () => {
    const unknown = await guest(
      ctx,
      "GET",
      "/api/v1/guest/guides/abcdefghijklmnopqrstuvwxyz/extras",
    );
    const extras = await guest(ctx, "GET", `/api/v1/guest/guides/${house.publicId}/extras`);
    expect(extras.statusCode).toBe(404);
    expect(extras.body).toBe(unknown.body);
    const benefits = await guest(ctx, "GET", `/api/v1/guest/guides/${house.publicId}/benefits`);
    expect(benefits.statusCode).toBe(404);
    const chat = await guest(ctx, "POST", "/api/v1/guest/chat/messages", {
      payload: {
        publicId: house.publicId,
        text: "¿A qué hora es el check-in?",
        language: "es",
        clientId: randomUUID(),
      },
    });
    expect(chat.statusCode).toBe(401);
    expect(chat.json()).toMatchObject({ code: "no_session" });
  });

  it("gives the whole guide to a stay session of the house, Benefits after it, then the house", async () => {
    const { stayId, cookie } = await staySession(ctx, team, house.propertyId, 0);
    const guide = await guideFor(house.publicId, cookie);
    expect(guide.access).toBe("stay");
    expect(guide.blocks.length).toBeGreaterThan(0);
    // A session of this house counts nowhere else.
    expect((await guideFor(neighbour.publicId, cookie)).access).toBe("house");
    await db.query(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
      crDate(-6),
      crDate(-3),
      stayId,
    ]);
    // ADR-0017: past the stay window, the house and the stay's Benefits, to 30 days after checkout.
    const after = await guideFor(house.publicId, cookie);
    expect(after.access).toBe("benefits");
    expect(after.blocks).toEqual([]);
    expect(after.lockedFields).toEqual([]);
    await db.query(`UPDATE stay SET check_in_date = $1, checkout_date = $2 WHERE id = $3`, [
      crDate(-34),
      crDate(-31),
      stayId,
    ]);
    expect((await guideFor(house.publicId, cookie)).access).toBe("house");
  });

  it("sends private, no-store on every session-dependent route, with or without a session", async () => {
    const { cookie } = await staySession(ctx, team, house.propertyId, 0);
    const routes = [
      `/api/v1/guest/guides/${house.publicId}`,
      `/api/v1/guest/guides/${house.publicId}/extras`,
      `/api/v1/guest/guides/${house.publicId}/benefits`,
      `/api/v1/guest/guides/${house.publicId}/benefits/businesses/${randomUUID()}`,
    ];
    for (const route of routes) {
      for (const withSession of [false, true]) {
        const response = await guest(ctx, "GET", route, withSession ? { cookie } : {});
        expect(response.headers["cache-control"], `${route} ${withSession}`).toBe(
          "private, no-store",
        );
      }
    }
    const opened = await lookup(house.publicId, "HM00000000");
    expect(opened.headers["cache-control"]).toBe("no-store");
  });
});

describe("the house link with Airbnb's confirmation code (FR-H01 to FR-H04)", () => {
  it("opens the stay's guide like its stay link, in any case, creating the link without an actor", async () => {
    const stayId = await airbnbStay(house, CODE);
    const response = await lookup(house.publicId, CODE.toLowerCase());
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({
      result: "open",
      guideUrl: `/g/${house.publicId}`,
      notice: null,
    } satisfies ReservationExchangeResponse);
    const cookie = cookieOf(response);
    expect(cookie).toMatch(/^guidesk_guest=/);
    expect((await guideFor(house.publicId, cookie!)).access).toBe("stay");
    const { rows } = await db.query<{ created_by: string | null; sessions: number }>(
      `SELECT l.created_by, (SELECT count(*)::int FROM guide_session s WHERE s.stay_link_id = l.id) AS sessions
         FROM stay_link l WHERE l.stay_id = $1`,
      [stayId],
    );
    expect(rows).toEqual([{ created_by: null, sessions: 1 }]);
    // The host's copy is the same link: no second one.
    await copyStayLink(ctx, team, house.propertyId, stayId);
    expect(
      (await db.query(`SELECT 1 FROM stay_link WHERE stay_id = $1`, [stayId])).rows,
    ).toHaveLength(1);
    // The same device again reuses its session: the same cookie, set again (ADR-0017).
    const again = await lookup(house.publicId, CODE, { cookie: cookie! });
    expect(cookieOf(again)).toBe(cookie);
  });

  it("gives a device that held another stay of the house the code's stay, and keeps it for a code not found", async () => {
    const ip = "203.0.113.41";
    const first = await airbnbStay(house, "HMFIRST001", 0);
    const second = await airbnbStay(house, "HMSECOND01", 1);
    const held = cookieOf(await lookup(house.publicId, "HMFIRST001", { ip }))!;
    const stayOf = async (cookie: string) =>
      (
        await db.query<{ stay_id: string }>(
          `SELECT l.stay_id FROM guide_session s JOIN stay_link l ON l.id = s.stay_link_id
            WHERE s.cookie_hash = encode(sha256(convert_to($1, 'UTF8')), 'hex')`,
          [cookie.split("=")[1]],
        )
      ).rows.map((row) => row.stay_id);
    // A code the calendar doesn't have, or one that isn't a code, leaves the session alone.
    for (const code of ["HMUNKNOWN9", "nope"]) {
      expect(cookieOf(await lookup(house.publicId, code, { cookie: held, ip })), code).toBeNull();
    }
    // The last code the guest opens wins, as with a personal link.
    const opened = await lookup(house.publicId, "HMSECOND01", { cookie: held, ip });
    expect(opened.json()).toMatchObject({ result: "open", notice: null });
    const replaced = cookieOf(opened)!;
    expect(replaced).not.toBe(held);
    expect(await stayOf(replaced)).toEqual([second]);
    expect(await stayOf(held)).toEqual([first]);
  });

  it("answers «waiting» alike for another house's code, an unknown code and a house without an Airbnb calendar", async () => {
    await airbnbStay(neighbour, "HMNEIGH001");
    const answers = [
      await lookup(house.publicId, "HMNEIGH001"),
      await lookup(house.publicId, "HMUNKNOWN1"),
      await lookup(noFeed.publicId, "HMUNKNOWN2"),
    ];
    for (const answer of answers) {
      expect(answer.statusCode).toBe(200);
      expect(answer.json()).toEqual({ result: "waiting" });
      expect(cookieOf(answer)).toBeNull();
    }
    expect(new Set(answers.map((answer) => answer.body)).size).toBe(1);
  });

  it("answers «invalid» for a malformed code and for a stay whose link the host revoked", async () => {
    for (const reference of ["", "HM123", "AB12345678", "HM12345678X", "HM1234567-"]) {
      const answer = await lookup(house.publicId, reference);
      expect(answer.statusCode, reference).toBe(200);
      expect(answer.json()).toEqual({ result: "invalid" });
    }
    const stayId = await airbnbStay(house, "HMREVOKE01", 1);
    await copyStayLink(ctx, team, house.propertyId, stayId);
    const revoked = await guideApi(
      ctx,
      team.owner,
      team,
      house.propertyId,
      "POST",
      `/share/stays/${stayId}/link/revoke`,
    );
    expect(revoked.statusCode).toBe(204);
    expect((await lookup(house.publicId, "HMREVOKE01")).json()).toEqual({ result: "invalid" });
  });

  it("skips cancelled stays, possible blocks and stays whose Benefits ended, and takes the earliest of several", async () => {
    await airbnbStay(house, "HMSKIPPED1", 0, { status: "cancelled" });
    await airbnbStay(house, "HMSKIPPED2", 0, { mayBeBlock: true });
    // Checkout 31 days ago: past the Benefits window too (ADR-0017).
    await airbnbStay(house, "HMSKIPPED3", -34);
    for (const code of ["HMSKIPPED1", "HMSKIPPED2", "HMSKIPPED3"]) {
      expect((await lookup(house.publicId, code)).json(), code).toEqual({ result: "waiting" });
    }
    const later = await airbnbStay(house, "HMTWICE001", 5);
    const earlier = await airbnbStay(house, "HMTWICE001", 2);
    const cookie = cookieOf(await lookup(house.publicId, "HMTWICE001"))!;
    const { rows } = await db.query<{ stay_id: string }>(
      `SELECT l.stay_id FROM guide_session s JOIN stay_link l ON l.id = s.stay_link_id
        WHERE s.cookie_hash = encode(sha256(convert_to($1, 'UTF8')), 'hex')`,
      [cookie.split("=")[1]],
    );
    expect(rows.map((row) => row.stay_id)).toEqual([earlier]);
    expect(rows.map((row) => row.stay_id)).not.toContain(later);
  });

  it("queues one refresh of the house's Airbnb calendars, with ids only, behind the 5-minute gate", async () => {
    await db.query(`UPDATE calendar_feed SET manual_refresh_at = NULL WHERE property_id = $1`, [
      house.propertyId,
    ]);
    await db.query(`DELETE FROM pgboss.job WHERE name = 'calendar.refresh'`);
    await lookup(house.publicId, "HMQUEUE001");
    await lookup(house.publicId, "HMQUEUE002");
    const jobs = await refreshJobs(house.propertyId);
    expect(jobs).toHaveLength(1);
    expect(Object.keys(jobs[0]!.data).sort()).toEqual(["feedId", "workspaceId"]);
    // A house without an Airbnb calendar queues nothing.
    await lookup(noFeed.publicId, "HMQUEUE003");
    expect(await refreshJobs(noFeed.propertyId)).toHaveLength(0);
  });

  it("queues at most 6 guest refreshes per house per day", async () => {
    await db.query(`DELETE FROM rate_limit_bucket WHERE key = $1`, [
      `guest-refresh:property:${house.propertyId}`,
    ]);
    await db.query(`DELETE FROM pgboss.job WHERE name = 'calendar.refresh'`);
    for (let attempt = 0; attempt < 8; attempt++) {
      await db.query(`UPDATE calendar_feed SET manual_refresh_at = NULL WHERE property_id = $1`, [
        house.propertyId,
      ]);
      await db.query(`DELETE FROM pgboss.job WHERE name = 'calendar.refresh'`);
      await lookup(house.publicId, `HMDAILY00${attempt}`);
    }
    const { rows } = await db.query<{ count: number }>(
      `SELECT count FROM rate_limit_bucket WHERE key = $1`,
      [`guest-refresh:property:${house.propertyId}`],
    );
    // Every attempt counts; from the 7th on, the cap refuses.
    expect(rows[0]?.count).toBe(8);
    // The 8th lookup stopped at the cap: the gate was open but nothing was queued.
    expect(await refreshJobs(house.propertyId)).toHaveLength(0);
  });

  it("limits lookups to 60 per hour per network address, in their own bucket", async () => {
    const ip = "203.0.113.77";
    // 55 lookups already this hour, keyed as the guest routes key the address.
    const key = createHash("sha256").update(`guest-ip:${ip}`).digest("hex");
    await db.query(
      `INSERT INTO rate_limit_bucket (key, window_start, count)
       VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / 3600) * 3600), 55)`,
      [`guest-reservation:ip:${key}`],
    );
    for (let attempt = 55; attempt < 60; attempt++) {
      expect((await lookup(house.publicId, "HM123", { ip })).statusCode).toBe(200);
    }
    const over = await lookup(house.publicId, "HM123", { ip });
    expect(over.statusCode).toBe(429);
    // The stay link exchange from the same address keeps its own bucket.
    const stayId = await addStay(ctx, team, house.propertyId, 3);
    const { token } = await copyStayLink(ctx, team, house.propertyId, stayId);
    const exchanged = await guest(ctx, "POST", "/api/v1/guest/stay-sessions", {
      payload: { token },
      headers: { "x-forwarded-for": ip },
    });
    expect(exchanged.statusCode).toBe(200);
  });

  it("counts an IPv6 client's whole /64 as one network address", async () => {
    const key = createHash("sha256").update("guest-ip:2001:db8:77:1::/64").digest("hex");
    await db.query(
      `INSERT INTO rate_limit_bucket (key, window_start, count)
       VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / 3600) * 3600), 59)`,
      [`guest-reservation:ip:${key}`],
    );
    const ip = (host: string) => `2001:db8:77:1:${host}`;
    expect((await lookup(house.publicId, "HM123", { ip: ip("a:b:c:1") })).statusCode).toBe(200);
    // Another address of the same /64 is the same network.
    expect((await lookup(house.publicId, "HM123", { ip: ip("d:e:f:2") })).statusCode).toBe(429);
    // The next /64 is another one.
    const next = await lookup(house.publicId, "HM123", { ip: "2001:db8:77:2::1" });
    expect(next.statusCode).toBe(200);
  });

  it("stops at 30 devices, like the stay link (FR-H10)", async () => {
    await airbnbStay(house, "HMDEVICE01", 4);
    for (let device = 0; device < 30; device++) {
      const answer = (
        await lookup(house.publicId, "HMDEVICE01")
      ).json() as ReservationExchangeResponse;
      expect(answer).toMatchObject({ result: "open", notice: null });
    }
    const over = await lookup(house.publicId, "HMDEVICE01");
    expect(over.json()).toMatchObject({ result: "open", notice: "device_limit" });
    expect(cookieOf(over)).toBeNull();
  });

  it("never stores the code in a job, a rate-limit key, a security event or the admin log", async () => {
    const codes = [CODE, "HMNEIGH001", "HMUNKNOWN1", "HMQUEUE001", "HMDAILY001", "HMDEVICE01"];
    const pattern = codes.join("|");
    const found = await db.query(
      `SELECT 'job' AS source FROM pgboss.job WHERE data::text ~* $1
       UNION ALL SELECT 'bucket' FROM rate_limit_bucket WHERE key ~* $1
       UNION ALL SELECT 'event' FROM security_event WHERE to_jsonb(security_event)::text ~* $1
       UNION ALL SELECT 'admin' FROM admin_action WHERE to_jsonb(admin_action)::text ~* $1`,
      [pattern],
    );
    expect(found.rows).toEqual([]);
  });
});

describe("Compartir (FR-H11)", () => {
  it("marks the Airbnb bookings the automated message opens, and no other stay", async () => {
    const ready = await airbnbStay(house, "HMSHARE001", 12);
    const block = await airbnbStay(house, "HMSHARE002", 16, { mayBeBlock: true });
    const noCode = await insertStay(db, team.workspaceId, house.propertyId, {
      source: "ical",
      calendarFeedId: feedId,
      checkInDate: crDate(20),
      checkoutDate: crDate(22),
      channel: "Airbnb",
    });
    const direct = await addStay(ctx, team, house.propertyId, 24);
    const response = await wsApi(
      ctx,
      team.owner,
      "GET",
      team.workspaceId,
      `/properties/${house.propertyId}/share`,
    );
    expect(response.statusCode, response.body).toBe(200);
    const stays = (response.json() as ShareOverview).stays ?? [];
    const opens = (stayId: string) =>
      stays.find((row) => row.stayId === stayId)?.opensWithReservation;
    expect(opens(ready)).toBe(true);
    expect(opens(block)).toBe(false);
    expect(opens(noCode)).toBe(false);
    expect(opens(direct)).toBe(false);
    expect(response.body).not.toContain("HMSHARE");
  });
});
