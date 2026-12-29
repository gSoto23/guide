import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { ModulesContainer } from "@nestjs/core";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { RequestMethod } from "@nestjs/common";
import { setAssurance, staffAccount } from "./admin-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { createTestApp, PORTAL_URL } from "./test-app.js";

/**
 * Admin access (spec 027 T015, FR-003, FR-004, research R2): every route under /v1/admin, read
 * from the app's controllers so a new route without the guard fails here, refuses the signed out,
 * hosts, staff without a passkey, and staff whose last strong sign-in was not a recent passkey.
 * Writes on money and access also need a passkey in the last 10 minutes (founder decision of
 * 2026-12-09 on standards A-03); the rest keep the 12-hour window. Fictional data.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;

interface Route {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  url: string;
  hasParams: boolean;
  /** The route as declared, e.g. `POST /api/v1/admin/settings`. */
  pattern?: string;
}

/** The writes on money and access (A-03, SEC-27); «Sacar de la red» is checked by its service. */
const STEP_UP_ROUTES = [
  "POST /api/v1/admin/businesses/:businessId/offers",
  "DELETE /api/v1/admin/businesses/:businessId/offers/:offerId",
  "POST /api/v1/admin/businesses/:businessId/accesses",
  "PATCH /api/v1/admin/businesses/:businessId/accesses/:accessId",
  "DELETE /api/v1/admin/businesses/:businessId/accesses/:accessId",
  // Spec 045 (FR-D05): «Reenviar correo».
  "POST /api/v1/admin/businesses/:businessId/accesses/:accessId/resend",
  "PUT /api/v1/admin/accounts/:workspaceId/plan",
  "POST /api/v1/admin/accounts/:workspaceId/top-ups",
  "PATCH /api/v1/admin/accounts/:workspaceId/top-ups/:topUpId",
  "PUT /api/v1/admin/settings",
  // Spec 031 (research D13): marking a statement paid, undoing it, the bank export and
  // «Marcar como pagados».
  "POST /api/v1/admin/statements/:statementId/payment",
  "DELETE /api/v1/admin/statements/:statementId/payment",
  "POST /api/v1/admin/payouts/export",
  "POST /api/v1/admin/payouts/batches/:batchId/paid",
  // Spec 033 (research R14): «Levantar pausa».
  "POST /api/v1/admin/businesses/:businessId/pause/lift",
  // Spec 033b (FR-011): «Corregir monto», «Anular compra» and «Revertir canje».
  "POST /api/v1/admin/purchases/:purchaseId/correct",
  "POST /api/v1/admin/purchases/:purchaseId/cancel",
  "POST /api/v1/admin/redemptions/:redemptionId/reverse",
  // Spec 034b (FR-023, B1): «Reintentar», «Perdonar» and the first month Guidesk charges for.
  "POST /api/v1/admin/accounts/:workspaceId/charges/:chargeId/retry",
  "POST /api/v1/admin/accounts/:workspaceId/charges/:chargeId/waive",
  "PUT /api/v1/admin/billing-start",
  // Spec 046 (FR-C02): entering a host's account for support; the service also wants a passkey.
  "POST /api/v1/admin/accounts/:workspaceId/support-access",
];

/** Reads whose query has a required field (spec 033: the purchases list needs its tab). */
const READ_QUERIES: Record<string, string> = {
  "/api/v1/admin/purchases": "?tab=invoices",
  "/api/v1/admin/purchases/export": "?tab=invoices",
};

function adminRoutes(): Route[] {
  const routes: Route[] = [];
  for (const module of ctx.app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const type = wrapper.metatype as (new (...args: never[]) => unknown) | undefined;
      if (!type) continue;
      const base = String(Reflect.getMetadata(PATH_METADATA, type) ?? "");
      if (!base.startsWith("v1/admin")) continue;
      for (const name of Object.getOwnPropertyNames(type.prototype)) {
        const handler = (type.prototype as Record<string, unknown>)[name];
        if (name === "constructor" || typeof handler !== "function") continue;
        const path = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
        if (path === undefined || method === undefined) continue;
        const full = `/api/${[base, path].filter((part) => part && part !== "/").join("/")}`;
        routes.push({
          method: RequestMethod[method] as Route["method"],
          url: full.replace(/:[A-Za-z]+/g, randomUUID()),
          hasParams: full.includes(":"),
          pattern: `${RequestMethod[method]} ${full}`,
        });
      }
    }
  }
  return routes;
}

function call(route: Route, cookie?: string) {
  const withBody = route.method !== "GET" && route.method !== "DELETE";
  return ctx.fastify.inject({
    method: route.method,
    url: route.url,
    headers: {
      origin: PORTAL_URL,
      ...(withBody ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
    },
    payload: withBody ? {} : undefined,
  });
}

let routes: Route[] = [];
let host = "";
let noPasskey = "";
let stale = "";
let emailed = "";
let fresh = "";
let lapsed = "";

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  routes = adminRoutes();
  host = await signIn(ctx, uniqueEmail("host"));
  noPasskey = (await staffAccount(ctx, db, { passkey: false })).cookie;
  stale = (await staffAccount(ctx, db, { passkey: true, age: "12 hours 1 minute" })).cookie;
  const emailedAccount = await staffAccount(ctx, db, { passkey: true });
  await setAssurance(db, emailedAccount.email, "email_otp", "1 minute");
  emailed = emailedAccount.cookie;
  fresh = (await staffAccount(ctx, db, { passkey: true })).cookie;
  lapsed = (await staffAccount(ctx, db, { passkey: true, age: "11 minutes" })).cookie;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("admin access (T015)", () => {
  it("finds the admin routes", () => {
    expect(routes.map((route) => `${route.method} ${route.url}`)).toEqual(
      expect.arrayContaining([
        "GET /api/v1/admin/me",
        "GET /api/v1/admin/zones",
        // Spec 033: «Resumen» and «Compras y auditoría».
        "GET /api/v1/admin/summary",
        "GET /api/v1/admin/warnings",
        "GET /api/v1/admin/purchases",
        "GET /api/v1/admin/missing-reports",
        "POST /api/v1/admin/codes/lookup",
      ]),
    );
  });

  it("refuses every admin route to everyone without a recent staff passkey", async () => {
    for (const route of routes) {
      const label = `${route.method} ${route.url}`;
      const anonymous = await call(route);
      expect(anonymous.statusCode, label).toBe(401);
      const asHost = await call(route, host);
      expect(asHost.statusCode, label).toBe(404);
      expect(asHost.json(), label).toMatchObject({ code: "not_found" });
      expect(asHost.body, label).not.toMatch(/admin|staff/i);
      expect((await call(route, noPasskey)).json(), label).toMatchObject({
        code: "passkey_required",
      });
      expect((await call(route, stale)).json(), label).toMatchObject({
        code: "step_up_required",
        methods: ["passkey"],
      });
      expect((await call(route, emailed)).json(), label).toMatchObject({
        code: "step_up_required",
        methods: ["passkey"],
      });
    }
  });

  it("asks for the passkey again on money and access writes after 10 minutes (A-03)", async () => {
    const patterns = routes.map((route) => route.pattern);
    expect(patterns).toEqual(expect.arrayContaining(STEP_UP_ROUTES));
    for (const route of routes.filter((r) => r.method !== "GET")) {
      const label = route.pattern ?? route.url;
      // «Salir» with nothing open answers 204 with no body (spec 046 FR-C04).
      const answer = await call(route, lapsed);
      const body = (answer.body ? answer.json() : {}) as { code?: string; methods?: string[] };
      if (STEP_UP_ROUTES.includes(route.pattern ?? "")) {
        expect(body, label).toMatchObject({ code: "step_up_required", methods: ["passkey"] });
      } else {
        // Profile, photos, souvenirs and status changes other than «Sacar de la red» stay under
        // the 12-hour sign-in: the empty body gets past the guards to validation or not found.
        expect(body.code, label).not.toBe("step_up_required");
      }
    }
  });

  it("lets staff with a recent passkey read every admin page's data", async () => {
    for (const route of routes.filter((r) => r.method === "GET" && !r.hasParams)) {
      const response = await call(
        { ...route, url: route.url + (READ_QUERIES[route.url] ?? "") },
        fresh,
      );
      expect(response.statusCode, `${route.url} ${response.body}`).toBe(200);
    }
    const me = await call({ method: "GET", url: "/api/v1/admin/me", hasParams: false }, fresh);
    expect(Object.keys(me.json<object>()).sort()).toEqual(["email", "hasWorkspace", "name"]);
    const zones = await call(
      { method: "GET", url: "/api/v1/admin/zones", hasParams: false },
      fresh,
    );
    // Other test files add their own zones to the shared database.
    expect(zones.json()).toEqual(
      expect.arrayContaining([expect.objectContaining({ slug: "la-fortuna", name: "La Fortuna" })]),
    );
  });

  it("says whether the staff member has a workspace to go back to (spec 045 FR-C01)", async () => {
    const me = async (cookie: string) =>
      (await call({ method: "GET", url: "/api/v1/admin/me", hasParams: false }, cookie)).json<{
        hasWorkspace: boolean;
      }>();
    // A sign-up gets a workspace of its own.
    expect((await me(fresh)).hasWorkspace).toBe(true);
    // An administrator the master invited signs up with none (spec 039).
    const invited = uniqueEmail("invited-staff");
    await db.query(
      `INSERT INTO staff_invitation (email, created_by)
       VALUES ($1, (SELECT id FROM "user" WHERE is_staff LIMIT 1))`,
      [invited],
    );
    const cookie = await signIn(ctx, invited);
    const { rows } = await db.query<{ id: string }>(
      `UPDATE "user" SET is_staff = true WHERE email = $1 RETURNING id`,
      [invited],
    );
    await db.query(
      `INSERT INTO passkey (id, public_key, user_id, credential_id, counter, device_type, backed_up)
       VALUES ($1, 'test-key', $2, $1, 0, 'singleDevice', false)`,
      [randomUUID(), rows[0]!.id],
    );
    await setAssurance(db, invited, "passkey", "1 minute");
    const memberships = (
      await ctx.fastify.inject({ method: "GET", url: "/api/v1/me", headers: { cookie } })
    ).json<{ memberships: unknown[] }>().memberships;
    expect(memberships).toEqual([]);
    expect((await me(cookie)).hasWorkspace).toBe(false);
  });

  it("says in /v1/me whether the account is staff", async () => {
    const read = async (cookie: string) =>
      (
        await ctx.fastify.inject({ method: "GET", url: "/api/v1/me", headers: { cookie } })
      ).json() as {
        isStaff: boolean;
      };
    expect((await read(host)).isStaff).toBe(false);
    expect((await read(fresh)).isStaff).toBe(true);
  });
});
