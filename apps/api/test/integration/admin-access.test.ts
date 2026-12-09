import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { ModulesContainer } from "@nestjs/core";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { RequestMethod } from "@nestjs/common";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { createTestApp, PORTAL_URL } from "./test-app.js";

/**
 * Admin access (spec 027 T015, FR-003, FR-004, research R2): every route under /v1/admin, read
 * from the app's controllers so a new route without the guard fails here, refuses the signed out,
 * hosts, staff without a passkey, and staff whose last strong sign-in was not a recent passkey.
 * Fictional data.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;

interface Route {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  url: string;
  hasParams: boolean;
}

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
        });
      }
    }
  }
  return routes;
}

function call(route: Route, cookie?: string) {
  return ctx.fastify.inject({
    method: route.method,
    url: route.url,
    headers: {
      origin: PORTAL_URL,
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    payload: route.method === "GET" || route.method === "DELETE" ? undefined : {},
  });
}

async function staffAccount(options: {
  passkey: boolean;
}): Promise<{ email: string; cookie: string }> {
  const email = uniqueEmail("staff");
  const cookie = await signIn(ctx, email);
  await db.query(`UPDATE "user" SET is_staff = true WHERE email = $1`, [email]);
  if (options.passkey) {
    await db.query(
      `INSERT INTO passkey (id, public_key, user_id, credential_id, counter, device_type, backed_up)
       SELECT $1, 'test-key', id, $1, 0, 'singleDevice', false FROM "user" WHERE email = $2`,
      [randomUUID(), email],
    );
  }
  return { email, cookie };
}

async function setAssurance(email: string, method: string, age: string): Promise<void> {
  await db.query(
    `UPDATE session_assurance SET method = $1, strong_auth_at = now() - $2::interval
      WHERE user_id = (SELECT id FROM "user" WHERE email = $3)`,
    [method, age, email],
  );
}

let routes: Route[] = [];
let host = "";
let noPasskey = "";
let stale = "";
let emailed = "";
let fresh = "";

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  routes = adminRoutes();
  host = await signIn(ctx, uniqueEmail("host"));
  noPasskey = (await staffAccount({ passkey: false })).cookie;
  const staleAccount = await staffAccount({ passkey: true });
  await setAssurance(staleAccount.email, "passkey", "12 hours 1 minute");
  stale = staleAccount.cookie;
  emailed = (await staffAccount({ passkey: true })).cookie;
  const freshAccount = await staffAccount({ passkey: true });
  await setAssurance(freshAccount.email, "passkey", "1 minute");
  fresh = freshAccount.cookie;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("admin access (T015)", () => {
  it("finds the admin routes", () => {
    expect(routes.map((route) => `${route.method} ${route.url}`)).toEqual(
      expect.arrayContaining(["GET /api/v1/admin/me", "GET /api/v1/admin/zones"]),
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

  it("lets staff with a recent passkey read every admin page's data", async () => {
    for (const route of routes.filter((r) => r.method === "GET" && !r.hasParams)) {
      const response = await call(route, fresh);
      expect(response.statusCode, `${route.url} ${response.body}`).toBe(200);
    }
    const me = await call({ method: "GET", url: "/api/v1/admin/me", hasParams: false }, fresh);
    expect(me.json()).toMatchObject({ demoAllowed: true });
    const zones = await call(
      { method: "GET", url: "/api/v1/admin/zones", hasParams: false },
      fresh,
    );
    expect(zones.json()).toEqual([
      expect.objectContaining({ slug: "la-fortuna", name: "La Fortuna" }),
    ]);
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
