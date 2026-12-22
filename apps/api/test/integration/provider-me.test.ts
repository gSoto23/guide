import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { ProviderBusiness, ProviderMe } from "@guidesk/contracts";
import { insertBusiness, insertZone } from "./benefits-helpers.js";
import { jsonHeaders, requestCode, signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { addAccess, providerCall } from "./provider-helpers.js";
import { PORTAL_URL, createTestApp } from "./test-app.js";

/**
 * Spec 029 US1 (T018; FR-003, FR-004, FR-005, FR-007): a business access signs in, becomes active
 * on its first panel visit, sees its businesses and its welcome once, and nothing of a business it
 * has no access to. Fictional businesses in Ecuador, where no other test file puts any.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let soda = "";
let tienda = "";

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  const zoneId = await insertZone(
    db,
    "cuenca-029",
    "Cuenca",
    "CUE",
    {
      latitude: -2.9001,
      longitude: -79.0059,
    },
    15,
  );
  soda = await insertBusiness(db, {
    name: "Soda Cuenca",
    country: "EC",
    latitude: -2.9,
    longitude: -79.0,
  });
  await db.query(`UPDATE business SET zone_id = $1 WHERE id = $2`, [zoneId, soda]);
  tienda = await insertBusiness(db, {
    name: "Tienda Colibrí EC",
    country: "EC",
    category: "souvenirs",
    discountBp: null,
  });
  await db.query(
    `INSERT INTO souvenir (shop_id, name, points, cost_crc, active) VALUES ($1, 'Taza', 40, 2000, true)`,
    [tienda],
  );
});

afterAll(async () => {
  await ctx.app.close();
  await db.close();
});

async function workspacesOf(email: string): Promise<number> {
  const { rows } = await db.query<{ count: string }>(
    `SELECT count(*) FROM membership m JOIN "user" u ON u.id = m.user_id WHERE u.email = $1`,
    [email],
  );
  return Number(rows[0]!.count);
}

async function accessRow(id: string) {
  const { rows } = await db.query<{
    status: string;
    activated_at: Date | null;
    last_seen_at: Date | null;
    welcomed_at: Date | null;
  }>(`SELECT status, activated_at, last_seen_at, welcomed_at FROM business_access WHERE id = $1`, [
    id,
  ]);
  return rows[0]!;
}

describe("GET /v1/provider/me", () => {
  it("activates a pending access once and gives the new user no host workspace", async () => {
    const email = uniqueEmail("caja-cuenca");
    const accessId = await addAccess(db, soda, email, "cashier");
    const cookie = await signIn(ctx, email);
    expect(await workspacesOf(email)).toBe(0);

    const first = await providerCall(ctx, cookie, "GET", "/me");
    expect(first.statusCode, first.body).toBe(200);
    expect(first.headers["cache-control"]).toBe("no-store");
    expect(first.json<ProviderMe>().accesses).toEqual([
      {
        accessId,
        businessId: soda,
        businessName: "Soda Cuenca",
        category: "food",
        zoneName: "Cuenca",
        country: "EC",
        role: "cashier",
        businessStatus: "active",
        welcomed: false,
      },
    ]);
    // Spec 039: the frame names the signed-in person, from their own account only.
    const { rows: users } = await db.query<{ name: string }>(
      `SELECT name FROM "user" WHERE email = $1`,
      [email],
    );
    expect(first.json<ProviderMe>().person).toEqual({ name: users[0]!.name, email });
    const activated = await accessRow(accessId);
    expect(activated.status).toBe("active");
    expect(activated.activated_at).not.toBeNull();

    // A second visit within the hour changes nothing; one later stamps the visit again.
    await providerCall(ctx, cookie, "GET", "/me");
    expect(await accessRow(accessId)).toEqual(activated);
    await db.query(
      `UPDATE business_access SET last_seen_at = now() - interval '2 hours' WHERE id = $1`,
      [accessId],
    );
    await providerCall(ctx, cookie, "GET", "/me");
    const later = await accessRow(accessId);
    expect(later.activated_at).toEqual(activated.activated_at);
    expect(later.last_seen_at!.getTime()).toBeGreaterThan(Date.now() - 60_000);

    const { rows } = await db.query(
      `SELECT metadata FROM security_event WHERE type = 'business_access.activated' AND target_id = $1`,
      [accessId],
    );
    expect(rows).toEqual([{ metadata: { businessId: soda, role: "cashier" } }]);
  });

  it("gives a first sign-in from the provider page no host workspace, even without an access", async () => {
    // The founder's staging check (029 step 3): an email with no access signed in on the provider
    // page and got an empty host workspace. The page's mark now spares it (FR-003).
    const stranger = uniqueEmail("sin-acceso-cuenca");
    const cookie = await signIn(ctx, stranger, { cookie: "guidesk.provider=1" });
    expect(await workspacesOf(stranger)).toBe(0);
    const me = await providerCall(ctx, cookie, "GET", "/me");
    expect(me.statusCode, me.body).toBe(200);
    expect(me.json<ProviderMe>().accesses).toEqual([]);

    // Only that mark counts; the host sign-in (no mark, or a cleared one) still gets a workspace.
    const cleared = uniqueEmail("anfitrion-cuenca");
    await signIn(ctx, cleared, { cookie: "guidesk.provider=" });
    expect(await workspacesOf(cleared)).toBe(1);
    const host = uniqueEmail("anfitrion-sin-marca");
    await signIn(ctx, host);
    expect(await workspacesOf(host)).toBe(1);
  });

  it("sets the mark when the provider form is submitted and clears it from the host form (F5)", async () => {
    const mark = (entry: string, origin = PORTAL_URL) =>
      ctx.fastify.inject({
        method: "POST",
        url: "/api/v1/sign-in-entry",
        headers: { origin, "content-type": "application/json" },
        payload: { entry },
      });
    const provider = await mark("provider");
    expect(provider.statusCode).toBe(204);
    expect(provider.headers["set-cookie"]).toMatch(
      /^guidesk\.provider=1; Path=\/api\/auth; Max-Age=900; HttpOnly; SameSite=Lax/,
    );
    const host = await mark("host");
    expect(host.statusCode).toBe(204);
    expect(host.headers["set-cookie"]).toMatch(
      /^guidesk\.provider=; Path=\/api\/auth; Max-Age=0; HttpOnly; SameSite=Lax/,
    );
    expect((await mark("staff")).statusCode).toBe(422);
    const crossSite = await mark("provider", "https://evil.example");
    expect(crossSite.statusCode).toBe(403);
    expect(crossSite.headers["set-cookie"]).toBeUndefined();

    // The cookie the endpoint set carries through a first sign-in: no host workspace.
    const email = uniqueEmail("marca-envio");
    const cookie = String(provider.headers["set-cookie"]).split(";")[0] as string;
    await signIn(ctx, email, { cookie });
    expect(await workspacesOf(email)).toBe(0);
  });

  it("still links a pending access when the sign-up carries the provider mark", async () => {
    const email = uniqueEmail("caja-marca");
    const accessId = await addAccess(db, soda, email, "cashier");
    const cookie = await signIn(ctx, email, { cookie: "guidesk.provider=1" });
    expect(await workspacesOf(email)).toBe(0);
    const me = (await providerCall(ctx, cookie, "GET", "/me")).json<ProviderMe>();
    expect(me.accesses.map((access) => access.accessId)).toEqual([accessId]);
    expect((await accessRow(accessId)).status).toBe("active");
  });

  it("consumes the mark on the sign-in it rode on, and only once that sign-in completes", async () => {
    const email = uniqueEmail("marca-usada");
    const sent = await requestCode(ctx, email, { cookie: "guidesk.provider=1" });
    expect(String(sent.headers["set-cookie"] ?? "")).not.toContain("guidesk.provider=");
    const signedIn = await ctx.fastify.inject({
      method: "POST",
      url: "/api/auth/sign-in/email-otp",
      headers: { ...jsonHeaders, cookie: "guidesk.provider=1" },
      payload: { email, otp: ctx.email.lastCodeFor(email) },
    });
    expect(signedIn.statusCode, signedIn.body).toBe(200);
    const cleared = ([] as string[])
      .concat(signedIn.headers["set-cookie"] ?? [])
      .find((cookie) => cookie.startsWith("guidesk.provider="));
    expect(cleared).toMatch(
      /^guidesk\.provider=; Path=\/api\/auth; Max-Age=0; HttpOnly; SameSite=Lax/,
    );
    expect(await workspacesOf(email)).toBe(0);
  });

  it("reaches an account that existed before its access was added (029 staging step 3)", async () => {
    const email = uniqueEmail("cuenta-antes");
    const cookie = await signIn(ctx, email, { cookie: "guidesk.provider=1" });
    expect((await providerCall(ctx, cookie, "GET", "/me")).json<ProviderMe>().accesses).toEqual([]);

    // Staff add the access afterwards; the same session sees it on its next request.
    const accessId = await addAccess(db, soda, email, "owner");
    const later = (await providerCall(ctx, cookie, "GET", "/me")).json<ProviderMe>();
    expect(later.accesses.map((access) => [access.accessId, access.role])).toEqual([
      [accessId, "owner"],
    ]);
    expect((await accessRow(accessId)).status).toBe("active");
    expect(await workspacesOf(email)).toBe(0);
  });

  it("lists two businesses for two accesses and leaves removed ones out", async () => {
    const email = uniqueEmail("duena-dos");
    await addAccess(db, soda, email, "owner");
    const shopAccess = await addAccess(db, tienda, email, "cashier");
    const cookie = await signIn(ctx, email);
    const both = (await providerCall(ctx, cookie, "GET", "/me")).json<ProviderMe>();
    expect(both.accesses.map((access) => [access.businessName, access.role])).toEqual([
      ["Soda Cuenca", "owner"],
      ["Tienda Colibrí EC", "cashier"],
    ]);
    await db.query(
      `UPDATE business_access SET status = 'removed', removed_at = now() WHERE id = $1`,
      [shopAccess],
    );
    const one = (await providerCall(ctx, cookie, "GET", "/me")).json<ProviderMe>();
    expect(one.accesses.map((access) => access.businessName)).toEqual(["Soda Cuenca"]);
    expect((await providerCall(ctx, cookie, "GET", `/businesses/${tienda}`)).statusCode).toBe(404);
  });

  it("tells /v1/me whether the person has a business access (FR-003)", async () => {
    const me = async (cookie: string) => {
      const response = await ctx.fastify.inject({
        method: "GET",
        url: "/api/v1/me",
        headers: { origin: PORTAL_URL, cookie },
      });
      expect(response.statusCode, response.body).toBe(200);
      return response.json<{ hasProviderAccess: boolean }>().hasProviderAccess;
    };
    const email = uniqueEmail("caja-me");
    const accessId = await addAccess(db, soda, email, "cashier");
    const cookie = await signIn(ctx, email);
    expect(await me(cookie)).toBe(true);
    await db.query(
      `UPDATE business_access SET status = 'removed', removed_at = now() WHERE id = $1`,
      [accessId],
    );
    expect(await me(cookie)).toBe(false);
    expect(await me(await signIn(ctx, uniqueEmail("anfitrion-me")))).toBe(false);
  });

  it("answers an empty list to a host and 401 without a session", async () => {
    const email = uniqueEmail("anfitriona");
    const host = await signIn(ctx, email);
    // No Guidesk contact is configured in tests (FR-037: the panel says whom to write to).
    expect((await providerCall(ctx, host, "GET", "/me")).json<ProviderMe>()).toEqual({
      accesses: [],
      person: { name: "", email },
      contactEmail: null,
    });
    expect((await providerCall(ctx, "", "GET", "/me")).statusCode).toBe(401);
  });
});

describe("GET /v1/provider/businesses/:businessId", () => {
  it("returns the offer, shop flag, lock and time zone of the caller's business only", async () => {
    const email = uniqueEmail("dueno-cuenca");
    await addAccess(db, soda, email, "owner");
    const cookie = await signIn(ctx, email);
    const response = await providerCall(ctx, cookie, "GET", `/businesses/${soda}`);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json<ProviderBusiness>()).toEqual({
      businessId: soda,
      name: "Soda Cuenca",
      category: "food",
      zoneName: "Cuenca",
      country: "EC",
      status: "active",
      role: "owner",
      offer: {
        guestDiscountBp: 1000,
        conditionEs: "En consumo en el local",
        conditionEn: "Dine-in only",
      },
      isShop: false,
      lock: null,
      timeZone: "America/Guayaquil",
      takesBookings: false,
      bookingsToAnswer: 0,
      hasBookings: false,
    });
    const other = await providerCall(ctx, cookie, "GET", `/businesses/${tienda}`);
    expect(other.statusCode).toBe(404);
    expect((await providerCall(ctx, cookie, "GET", "/businesses/no-es-uuid")).statusCode).toBe(404);
    const { rows } = await db.query(
      `SELECT 1 FROM security_event WHERE type = 'access.cross_business_denied' AND target_id = $1`,
      [tienda],
    );
    expect(rows.length).toBeGreaterThan(0);
  });

  it("says a shop is a shop, and a business out of the network is out", async () => {
    const email = uniqueEmail("caja-colibri");
    await addAccess(db, tienda, email, "cashier");
    const cookie = await signIn(ctx, email);
    const shop = (
      await providerCall(ctx, cookie, "GET", `/businesses/${tienda}`)
    ).json<ProviderBusiness>();
    expect(shop).toMatchObject({ isShop: true, offer: null, status: "active" });
    const out = await insertBusiness(db, { name: "Soda Fuera EC", country: "EC", status: "out" });
    const outEmail = uniqueEmail("caja-fuera");
    await addAccess(db, out, outEmail, "owner");
    const outCookie = await signIn(ctx, outEmail);
    const me = (await providerCall(ctx, outCookie, "GET", "/me")).json<ProviderMe>();
    expect(me.accesses).toEqual([expect.objectContaining({ businessStatus: "out" })]);
    expect(
      (await providerCall(ctx, outCookie, "GET", `/businesses/${out}`)).json<ProviderBusiness>(),
    ).toMatchObject({ status: "out" });
  });

  it("shows a business pause and an access lock, the pause first", async () => {
    const email = uniqueEmail("caja-bloqueada");
    const accessId = await addAccess(db, soda, email, "cashier");
    const cookie = await signIn(ctx, email);
    await db.query(
      `INSERT INTO auth_lockout (key, failure_count, locked_until) VALUES ($1, 5, now() + interval '10 minutes')`,
      [`provider:access:${accessId}`],
    );
    const locked = (
      await providerCall(ctx, cookie, "GET", `/businesses/${soda}`)
    ).json<ProviderBusiness>();
    expect(locked.lock).toMatchObject({ scope: "access", staff: false, until: expect.any(String) });
    await db.query(
      `INSERT INTO auth_lockout (key, failure_count, locked_until) VALUES ($1, 20, 'infinity')`,
      [`provider:business:${soda}`],
    );
    const paused = (
      await providerCall(ctx, cookie, "GET", `/businesses/${soda}`)
    ).json<ProviderBusiness>();
    expect(paused.lock).toEqual({ scope: "business", staff: true, until: null });
    await db.query(`DELETE FROM auth_lockout WHERE key = ANY($1)`, [
      [`provider:access:${accessId}`, `provider:business:${soda}`],
    ]);
  });
});

describe("POST /v1/provider/businesses/:businessId/welcome", () => {
  it("sets welcomed_at once and shows the welcome as seen", async () => {
    const email = uniqueEmail("caja-bienvenida");
    const accessId = await addAccess(db, soda, email, "cashier");
    const cookie = await signIn(ctx, email);
    await providerCall(ctx, cookie, "GET", "/me");
    const done = await providerCall(ctx, cookie, "POST", `/businesses/${soda}/welcome`);
    expect(done.statusCode, done.body).toBe(204);
    const first = (await accessRow(accessId)).welcomed_at;
    expect(first).not.toBeNull();
    await providerCall(ctx, cookie, "POST", `/businesses/${soda}/welcome`);
    expect((await accessRow(accessId)).welcomed_at).toEqual(first);
    const me = (await providerCall(ctx, cookie, "GET", "/me")).json<ProviderMe>();
    expect(me.accesses[0]).toMatchObject({ welcomed: true });
    expect(
      (await providerCall(ctx, cookie, "POST", `/businesses/${tienda}/welcome`)).statusCode,
    ).toBe(404);
  });
});
