import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { DemoAccountResult } from "@guidesk/contracts";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { systemQuery, uniqueEmail } from "./helpers.js";
import { newOwner } from "./invitation-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Demo accounts from the admin portal (spec 027 T048, FR-035): for an existing account with a
 * verified email, never on production, and the result holds names and guide links only (no code,
 * no stay link). The demo content itself is tested in `demo-seed.test.ts`. Fictional accounts.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let staff = "";

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  staff = (await staffAccount(ctx, db, { passkey: true })).cookie;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("admin demo accounts (T048)", () => {
  it("creates a demo workspace for a verified account and returns its guide links only", async () => {
    const owner = await newOwner(ctx, "demo-admin");
    const response = await adminCall(ctx, staff, "POST", "/accounts/demo", {
      email: owner.email.toUpperCase(),
    });
    expect(response.statusCode, response.body).toBe(201);
    const result = response.json<DemoAccountResult>();
    expect(result.workspaceName).toBe("Demo · Guidesk");
    expect(result.guides).toHaveLength(3);
    expect(result.guides[0]!.url).toContain("/g/");
    expect(response.body).not.toContain("/s/");
    expect(Object.keys(result).sort()).toEqual(["guides", "workspaceId", "workspaceName"]);
    const { rows } = await db.query<{ demo: boolean }>(`SELECT demo FROM workspace WHERE id = $1`, [
      result.workspaceId,
    ]);
    expect(rows[0]!.demo).toBe(true);

    // Spec 037 FR-002: one demo at a time per account.
    const second = await adminCall(ctx, staff, "POST", "/accounts/demo", { email: owner.email });
    expect(second.statusCode, second.body).toBe(409);
    expect(second.json()).toMatchObject({ code: "demo_exists" });
  }, 120_000);

  it("refuses an unknown or unverified email", async () => {
    const unknown = await adminCall(ctx, staff, "POST", "/accounts/demo", {
      email: uniqueEmail("nadie"),
    });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toMatchObject({ code: "unknown_account" });
    const unverified = uniqueEmail("sin-verificar");
    await db.query(
      `INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, 'Sin verificar', $2, false)`,
      [`demo-admin-unverified-${Date.now()}`, unverified],
    );
    const refused = await adminCall(ctx, staff, "POST", "/accounts/demo", { email: unverified });
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toMatchObject({ code: "unverified_account" });
    expect((await adminCall(ctx, staff, "POST", "/accounts/demo", { email: "x" })).statusCode).toBe(
      422,
    );
  });
});

/** Production refuses the simulated gateway (spec 034b FR-026). Made-up keys: nothing is called. */
const PRODUCTION = {
  STAGE: "production",
  PAYMENTS_MODE: "tilopay",
  TILOPAY_API_USER: "test-user",
  TILOPAY_API_PASSWORD: "test-password",
  TILOPAY_KEY: "test-key",
};

describe("admin demo accounts on production (T048)", () => {
  let production: Awaited<ReturnType<typeof createTestApp>>;
  let cookie = "";

  beforeAll(async () => {
    production = await createTestApp(inject("databaseUrl"), PRODUCTION);
    cookie = (await staffAccount(production, db, { passkey: true })).cookie;
  });

  afterAll(async () => {
    await production.app.close();
    // createTestApp writes its environment into process.env; later apps are not production.
    for (const name of Object.keys(PRODUCTION)) delete process.env[name];
  });

  it("is not offered and the endpoint refuses", async () => {
    const owner = await newOwner(production, "demo-prod");
    const me = await adminCall(production, cookie, "GET", "/me");
    expect(me.json()).toMatchObject({ demoAllowed: false });
    const refused = await adminCall(production, cookie, "POST", "/accounts/demo", {
      email: owner.email,
    });
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toMatchObject({ code: "demo_not_allowed" });
  });
});
