import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { ProviderBusiness, ProviderValidationView } from "@guidesk/contracts";
import { businessTimeZone, todayIn } from "@guidesk/domain";
import { insertBusiness, insertZone, liveCode } from "./benefits-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { insertStay, seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { addAccess, providerCall, queryCounter } from "./provider-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 029 US2 (T026; FR-010 to FR-014, FR-041): Validar answers valid, expired, not yet valid,
 * revoked, another country or unknown, records every attempt, and limits, locks and pauses.
 * Fictional houses and businesses in Mexico (and one house in Colombia), where no other test file
 * puts any.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let zoneId = "";
let houseTulum = "";
let houseBogota = "";
let taqueria = "";
let tienda = "";
let cenote = "";
let fuera = "";

const CANCUN = "America/Cancun";
const GUEST_NAME = "Ana Prueba Huésped";
const HOUSE_NAME = "Casa Tulum Prueba";
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

/** The local day `offset` days from today in `timeZone` (no daylight saving in either zone). */
function dayIn(timeZone: string, offset: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offset * 24 * 60 * 60 * 1000));
}

function randomPart(): string {
  return Array.from(
    { length: 4 },
    () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)],
  ).join("");
}

async function insertHouse(
  name: string,
  place: { country: string; timeZone: string; latitude: number; longitude: number },
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, country,
       time_zone, latitude, longitude, created_by)
     VALUES ($1, $2, ARRAY['es'], 'ready', 'manual', $3, $4, $5, $6, $7) RETURNING id`,
    [
      team.workspaceId,
      name,
      place.country,
      place.timeZone,
      place.latitude,
      place.longitude,
      team.owner.userId,
    ],
  );
  return rows[0]!.id;
}

/** A stay with the guest's name; the database gives it a code when its checkout is not past. */
async function stayCode(propertyId: string, checkIn: string, checkout: string): Promise<string> {
  const stayId = await insertStay(db, team.workspaceId, propertyId, {
    checkInDate: checkIn,
    checkoutDate: checkout,
    guestName: GUEST_NAME,
  });
  const code = await liveCode(db, stayId);
  expect(code, "the stay has no code").toBeTruthy();
  return code!;
}

/**
 * A code whose 30 days after checkout are over (FR-003 as amended 2026-12-27): inserted by hand,
 * since none is issued for a past stay.
 */
async function endedCode(): Promise<string> {
  const stayId = await insertStay(db, team.workspaceId, houseTulum, {
    checkInDate: dayIn(CANCUN, -35),
    checkoutDate: dayIn(CANCUN, -31),
    guestName: GUEST_NAME,
  });
  const code = `TUL-${randomPart()}-${randomPart()}`;
  await db.query(
    `INSERT INTO benefit_code (workspace_id, stay_id, zone_id, code) VALUES ($1, $2, $3, $4)`,
    [team.workspaceId, stayId, zoneId, code],
  );
  return code;
}

async function accessCookie(businessId: string, role: "owner" | "cashier", prefix: string) {
  const email = uniqueEmail(prefix);
  const accessId = await addAccess(db, businessId, email, role);
  return { accessId, cookie: await signIn(ctx, email) };
}

const validate = (cookie: string, businessId: string, code: string) =>
  providerCall(ctx, cookie, "POST", `/businesses/${businessId}/validations`, { code });

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "provval");
  zoneId = await insertZone(
    db,
    "tulum-029",
    "Tulum",
    "TUL",
    { latitude: 20.2114, longitude: -87.4654 },
    15,
  );
  houseTulum = await insertHouse(HOUSE_NAME, {
    country: "MX",
    timeZone: CANCUN,
    latitude: 20.212,
    longitude: -87.466,
  });
  houseBogota = await insertHouse("Casa Bogotá Prueba", {
    country: "CO",
    timeZone: "America/Bogota",
    latitude: 4.6,
    longitude: -74.08,
  });
  const inTulum = { country: "MX", latitude: 20.21, longitude: -87.46 };
  taqueria = await insertBusiness(db, { name: "Taquería Tulum", ...inTulum });
  tienda = await insertBusiness(db, {
    name: "Tienda Tulum",
    category: "souvenirs",
    discountBp: null,
    ...inTulum,
  });
  cenote = await insertBusiness(db, { name: "Cenote Tulum", category: "tours", ...inTulum });
  fuera = await insertBusiness(db, { name: "Taquería Fuera", status: "out", ...inTulum });
  await db.query(`UPDATE business SET zone_id = $1 WHERE id = ANY($2::uuid[])`, [
    zoneId,
    [taqueria, tienda, cenote, fuera],
  ]);
  await db.query(
    `INSERT INTO souvenir (shop_id, name, points, cost_crc, active) VALUES ($1, 'Taza', 40, 2000, true)`,
    [tienda],
  );
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

describe("POST …/validations", () => {
  let validId = "";

  it("answers a valid code with its last day, place and offer, and nothing about the guest", async () => {
    const code = await stayCode(houseTulum, dayIn(CANCUN, -1), dayIn(CANCUN, 3));
    const { accessId, cookie } = await accessCookie(taqueria, "cashier", "caja-tulum");
    const response = await validate(cookie, taqueria, code.toLowerCase().replaceAll("-", " "));
    expect(response.statusCode, response.body).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    const body = response.json<ProviderValidationView>();
    expect(body).toEqual({
      validationId: expect.any(String),
      createdAt: expect.any(String),
      result: "valid",
      code,
      validUntil: dayIn(CANCUN, 33),
      lastDay: null,
      place: { zoneName: "Tulum", country: "MX" },
      offer: {
        guestDiscountBp: 1000,
        conditionEs: "En consumo en el local",
        conditionEn: "Dine-in only",
      },
      balance: null,
      purchase: null,
      redemption: null,
      registrableUntil: expect.any(String),
      booking: null,
    });
    expect(Date.parse(body.registrableUntil!) - Date.parse(body.createdAt)).toBe(
      24 * 60 * 60 * 1000,
    );
    // AC-SEC-011: no guest, house, guide, link or contact.
    for (const secret of [GUEST_NAME, HOUSE_NAME, team.workspaceId, houseTulum, team.owner.email]) {
      expect(response.body).not.toContain(secret);
    }
    validId = body.validationId;
    const { rows } = await db.query<{
      result: string;
      business_access_id: string;
      offer_id: string | null;
      typed_code: string | null;
    }>(
      `SELECT result, business_access_id, offer_id, typed_code FROM code_validation WHERE id = $1`,
      [validId],
    );
    expect(rows[0]).toMatchObject({
      result: "valid",
      business_access_id: accessId,
      typed_code: null,
    });
    expect(rows[0]!.offer_id).toBeTruthy();

    // The 8 symbols after the prefix take the business's zone prefix (FR-010).
    const short = await validate(cookie, taqueria, code.slice(4));
    expect(short.json<ProviderValidationView>()).toMatchObject({ result: "valid", code });
  });

  it("answers expired, not yet valid, revoked and another country", async () => {
    const { cookie } = await accessCookie(taqueria, "cashier", "caja-estados");
    const expired = await validate(cookie, taqueria, await endedCode());
    expect(expired.json<ProviderValidationView>()).toMatchObject({
      result: "expired",
      lastDay: dayIn(CANCUN, -1),
      validUntil: null,
      place: null,
      offer: null,
      registrableUntil: null,
    });

    // A code works from the booking (amended 2026-12-27): before arrival it is valid at the till.
    const upcoming = await stayCode(houseTulum, dayIn(CANCUN, 2), dayIn(CANCUN, 5));
    expect(
      (await validate(cookie, taqueria, upcoming)).json<ProviderValidationView>(),
    ).toMatchObject({
      result: "valid",
      validUntil: dayIn(CANCUN, 35),
    });

    const revoked = await stayCode(houseTulum, dayIn(CANCUN, -1), dayIn(CANCUN, 1));
    await db.query(`UPDATE benefit_code SET revoked_at = now() WHERE code = $1`, [revoked]);
    expect(
      (await validate(cookie, taqueria, revoked)).json<ProviderValidationView>(),
    ).toMatchObject({
      result: "revoked",
      offer: null,
    });

    const bogota = await stayCode(
      houseBogota,
      dayIn("America/Bogota", -1),
      dayIn("America/Bogota", 2),
    );
    expect(bogota.startsWith("CO-")).toBe(true);
    expect((await validate(cookie, taqueria, bogota)).json<ProviderValidationView>()).toMatchObject(
      {
        result: "other_country",
        code: bogota,
        place: null,
        offer: null,
      },
    );
  });

  it("records an unknown code with the typed text, capped, and no code", async () => {
    const { cookie } = await accessCookie(taqueria, "cashier", "caja-desconocido");
    const typed = "ESTO-NO-ES-UN-CODIGO-DE-GUIDESK-NADA";
    const response = await validate(cookie, taqueria, `  ${typed}  `);
    expect(response.statusCode, response.body).toBe(201);
    const body = response.json<ProviderValidationView>();
    expect(body).toMatchObject({ result: "unknown", code: null, offer: null, place: null });
    const { rows } = await db.query<{
      code: string | null;
      typed_code: string;
      benefit_code_id: null;
    }>(`SELECT code, typed_code, benefit_code_id FROM code_validation WHERE id = $1`, [
      body.validationId,
    ]);
    expect(rows[0]).toEqual({ code: null, typed_code: typed.slice(0, 32), benefit_code_id: null });
    // A well-formed code that does not exist is unknown too.
    const missing = await validate(cookie, taqueria, `TUL-${randomPart()}-${randomPart()}`);
    expect(missing.json<ProviderValidationView>().result).toBe("unknown");
  });

  it("shows the code's points at a shop", async () => {
    const code = await stayCode(houseTulum, dayIn(CANCUN, 0), dayIn(CANCUN, 2));
    const { cookie } = await accessCookie(tienda, "cashier", "caja-tienda");
    const body = (await validate(cookie, tienda, code)).json<ProviderValidationView>();
    expect(body).toMatchObject({ result: "valid", balance: 0, offer: null });
  });

  it("reads a validation back, and only the business's own", async () => {
    const { cookie } = await accessCookie(taqueria, "owner", "dueno-tulum");
    const read = await providerCall(
      ctx,
      cookie,
      "GET",
      `/businesses/${taqueria}/validations/${validId}`,
    );
    expect(read.statusCode, read.body).toBe(200);
    expect(read.json<ProviderValidationView>()).toMatchObject({
      validationId: validId,
      result: "valid",
      place: { zoneName: "Tulum", country: "MX" },
      purchase: null,
    });
    const other = await accessCookie(cenote, "owner", "dueno-cenote");
    for (const url of [
      `/businesses/${cenote}/validations/${validId}`,
      `/businesses/${taqueria}/validations/${validId}`,
      `/businesses/${cenote}/validations/no-es-uuid`,
    ]) {
      expect((await providerCall(ctx, other.cookie, "GET", url)).statusCode).toBe(404);
    }
  });

  it("refuses a business out of the network, a host and a request without a session", async () => {
    const out = await accessCookie(fuera, "owner", "dueno-fuera");
    const code = await stayCode(houseTulum, dayIn(CANCUN, 0), dayIn(CANCUN, 1));
    const refused = await validate(out.cookie, fuera, code);
    expect(refused.statusCode).toBe(409);
    expect(refused.json<{ code: string }>().code).toBe("business_out");
    expect((await validate(team.owner.cookie, taqueria, code)).statusCode).toBe(404);
    expect((await validate("", taqueria, code)).statusCode).toBe(401);
  });

  it("runs at most 5 queries beyond what every provider route runs", async () => {
    const count = queryCounter(ctx);
    const { cookie } = await accessCookie(taqueria, "cashier", "caja-consultas");
    const code = await stayCode(houseTulum, dayIn(CANCUN, 0), dayIn(CANCUN, 2));
    // A read of a validation that does not exist: the session, the access, then one lookup.
    const baseline = await count(() =>
      providerCall(
        ctx,
        cookie,
        "GET",
        `/businesses/${taqueria}/validations/00000000-0000-4000-8000-000000000000`,
      ),
    );
    const first = await count(() => validate(cookie, taqueria, code));
    const tenth = await (async () => {
      for (let i = 0; i < 8; i++) await validate(cookie, taqueria, code);
      return count(() => validate(cookie, taqueria, code));
    })();
    expect(first - (baseline - 1)).toBeLessThanOrEqual(5);
    expect(tenth).toBe(first);
  });

  it("keeps the 5 queries when the code has a confirmed booking today (spec 030 FR-023)", async () => {
    const count = queryCounter(ctx);
    const { cookie } = await accessCookie(taqueria, "cashier", "caja-reserva");
    const code = await stayCode(houseTulum, dayIn(CANCUN, 0), dayIn(CANCUN, 2));
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO booking (business_id, code_id, local_date, local_time, party_size, language,
         answer_by, over_at)
       SELECT $1, id, $3, '19:00', 2, 'es', now() + interval '2 hours', now() + interval '2 hours'
         FROM benefit_code WHERE code = $2
       RETURNING id`,
      [taqueria, code, todayIn(businessTimeZone("MX"), new Date())],
    );
    const bookingId = rows[0]!.id;
    const confirm = await providerCall(
      ctx,
      cookie,
      "POST",
      `/businesses/${taqueria}/bookings/${bookingId}/confirm`,
    );
    expect(confirm.statusCode, confirm.body).toBe(200);
    const baseline = await count(() =>
      providerCall(
        ctx,
        cookie,
        "GET",
        `/businesses/${taqueria}/validations/00000000-0000-4000-8000-000000000000`,
      ),
    );
    let view: ProviderValidationView | undefined;
    const queries = await count(async () => {
      view = (await validate(cookie, taqueria, code)).json<ProviderValidationView>();
    });
    expect(view?.booking).toEqual({ bookingId, date: expect.any(String), time: "19:00" });
    expect(queries - (baseline - 1)).toBeLessThanOrEqual(5);
  });
});

describe("limits, locks and pauses (FR-014, AC-SEC-004)", () => {
  it("refuses the 31st validation of an access in 10 minutes", async () => {
    const { cookie } = await accessCookie(cenote, "cashier", "caja-limite");
    const code = await stayCode(houseTulum, dayIn(CANCUN, 0), dayIn(CANCUN, 2));
    for (let i = 0; i < 30; i++) {
      expect((await validate(cookie, cenote, code)).statusCode).toBe(201);
    }
    const refused = await validate(cookie, cenote, code);
    expect(refused.statusCode).toBe(429);
    expect(refused.json<{ code: string }>().code).toBe("rate_limited");
    expect(Number(refused.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("locks an access after 5 unknown codes in 15 minutes, and only that access", async () => {
    const locked = await accessCookie(cenote, "cashier", "caja-bloqueo");
    const other = await accessCookie(cenote, "cashier", "caja-libre");
    for (let i = 0; i < 5; i++) {
      const response = await validate(locked.cookie, cenote, `TUL-${randomPart()}-${randomPart()}`);
      expect(response.json<ProviderValidationView>().result).toBe("unknown");
    }
    const code = await stayCode(houseTulum, dayIn(CANCUN, 0), dayIn(CANCUN, 2));
    const refused = await validate(locked.cookie, cenote, code);
    expect(refused.statusCode).toBe(429);
    const problem = refused.json<{ code: string; until: string }>();
    expect(problem.code).toBe("access_locked");
    expect(Date.parse(problem.until)).toBeGreaterThan(Date.now());
    const { rows } = await db.query(
      `SELECT 1 FROM audit_warning WHERE rule = 'access_locked' AND business_access_id = $1`,
      [locked.accessId],
    );
    expect(rows).toHaveLength(1);
    const business = (
      await providerCall(ctx, locked.cookie, "GET", `/businesses/${cenote}`)
    ).json<ProviderBusiness>();
    expect(business.lock).toMatchObject({ scope: "access", staff: false });
    expect((await validate(other.cookie, cenote, code)).statusCode).toBe(201);
  });

  it("pauses a business at 20 unknown codes in 24 hours, and until staff the second time in 7 days", async () => {
    const pausada = await insertBusiness(db, {
      name: "Taquería Pausada",
      country: "MX",
      latitude: 20.21,
      longitude: -87.46,
    });
    const { accessId, cookie } = await accessCookie(pausada, "cashier", "caja-pausa");
    const key = `provider:business:${pausada}`;
    const almost = () =>
      db.query(
        `INSERT INTO auth_lockout (key, failure_count, window_started_at, locked_until)
         VALUES ($1, 19, now(), NULL)
         ON CONFLICT (key) DO UPDATE SET failure_count = 19, window_started_at = now(),
           locked_until = NULL`,
        [key],
      );
    const code = await stayCode(houseTulum, dayIn(CANCUN, 0), dayIn(CANCUN, 2));

    await almost();
    await validate(cookie, pausada, `TUL-${randomPart()}-${randomPart()}`);
    const paused = await validate(cookie, pausada, code);
    expect(paused.statusCode).toBe(429);
    const first = paused.json<{ code: string; until: string | null }>();
    expect(first.code).toBe("business_paused");
    expect(first.until).not.toBeNull();

    await almost();
    await db.query(`DELETE FROM auth_lockout WHERE key = $1`, [`provider:access:${accessId}`]);
    await validate(cookie, pausada, `TUL-${randomPart()}-${randomPart()}`);
    const again = await validate(cookie, pausada, code);
    expect(again.json<{ code: string; until: string | null }>()).toMatchObject({
      code: "business_paused",
      until: null,
    });
    const business = (
      await providerCall(ctx, cookie, "GET", `/businesses/${pausada}`)
    ).json<ProviderBusiness>();
    expect(business.lock).toEqual({ until: null, scope: "business", staff: true });
    const { rows } = await db.query<{ detail: { untilStaff: boolean } }>(
      `SELECT detail FROM audit_warning WHERE rule = 'business_paused' AND business_id = $1
       ORDER BY created_at`,
      [pausada],
    );
    expect(rows.map((row) => row.detail.untilStaff)).toEqual([false, true]);
  });
});
