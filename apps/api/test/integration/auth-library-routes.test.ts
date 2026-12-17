import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { freshSessionMiddleware } from "better-auth/api";
import { AUTH_INSTANCE, type GuideskAuth } from "../../src/auth/auth.js";
import { DISABLED_AUTH_PATHS } from "../../src/auth/auth-events.js";
import { signIn, systemQuery, totpCode, uniqueEmail } from "./helpers.js";
import { addPasskey, passkeyOf, usePasskey } from "./passkeys.js";
import { createTestApp, PORTAL_URL, updateCookies } from "./test-app.js";

/**
 * Spec 038 FR-054 (founder, 2026-12-16): after confirming who they are, a person adds a passkey
 * however old the sign-in is. The library's own rule on the age of a sign-in is off, so this also
 * lists the library's open routes, and fails when an update of the library changes them.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const call = (method: "GET" | "POST", url: string, cookie: string, payload: object = {}) =>
  ctx.fastify.inject({
    method,
    url,
    headers: {
      origin: PORTAL_URL,
      cookie,
      ...(method === "POST" ? { "content-type": "application/json" } : {}),
    },
    ...(method === "POST" ? { payload } : {}),
  });

/** Signed in two days ago, and nothing confirmed since. */
async function age(email: string) {
  const user = `(SELECT id FROM "user" WHERE email = $1)`;
  await db.query(
    `UPDATE session SET created_at = now() - interval '2 days' WHERE user_id = ${user}`,
    [email],
  );
  await db.query(
    `UPDATE session_assurance SET strong_auth_at = now() - interval '2 days' WHERE user_id = ${user}`,
    [email],
  );
}

async function confirmByEmail(email: string, cookie: string) {
  const sent = await call("POST", "/api/v1/me/step-up/challenge", cookie, { method: "email_otp" });
  expect(sent.statusCode, sent.body).toBe(202);
  const done = await call("POST", "/api/v1/me/step-up/verify", cookie, {
    method: "email_otp",
    code: ctx.email.lastCodeFor(email),
  });
  expect(done.statusCode, done.body).toBe(200);
}

async function passkeysOf(email: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM passkey p JOIN "user" u ON u.id = p.user_id WHERE u.email = $1`,
    [email],
  );
  return rows[0]!.n;
}

const refused = (code: string) => {
  const answer = { status: 403, code };
  return { start: answer, finish: answer };
};
const ADDED = { start: { status: 200, code: null }, finish: { status: 200, code: null } };

describe("adding a passkey two days after signing in (FR-054)", () => {
  it("asks who it is first, then adds it to an account with no second factor", async () => {
    const email = uniqueEmail("passkey-first");
    const cookie = await signIn(ctx, email);
    await age(email);
    expect(await addPasskey(ctx, cookie)).toEqual(refused("STEP_UP_REQUIRED"));
    expect(await passkeysOf(email)).toBe(0);

    await confirmByEmail(email, cookie);
    expect(await addPasskey(ctx, cookie)).toEqual(ADDED);
    expect(await passkeysOf(email)).toBe(1);
  });

  it("takes the confirmation of the last 10 minutes only", async () => {
    const email = uniqueEmail("passkey-late");
    const cookie = await signIn(ctx, email);
    await age(email);
    await confirmByEmail(email, cookie);
    await db.query(
      `UPDATE session_assurance SET strong_auth_at = now() - interval '11 minutes'
        WHERE user_id = (SELECT id FROM "user" WHERE email = $1)`,
      [email],
    );
    expect(await addPasskey(ctx, cookie)).toEqual(refused("STEP_UP_REQUIRED"));
    expect(await passkeysOf(email)).toBe(0);
  });

  it("needs the passkey the person already has, and an email code isn't enough", async () => {
    const email = uniqueEmail("passkey-another");
    const cookie = await signIn(ctx, email);
    const passkey = await passkeyOf(db, email);
    await age(email);
    expect(await addPasskey(ctx, cookie)).toEqual(refused("STEP_UP_REQUIRED"));
    await confirmByEmail(email, cookie);
    expect(await addPasskey(ctx, cookie)).toEqual(refused("SECOND_FACTOR_REQUIRED"));
    expect(await passkeysOf(email)).toBe(1);

    const confirmed = await usePasskey(ctx, cookie, passkey);
    expect(await addPasskey(ctx, confirmed)).toEqual(ADDED);
    expect(await passkeysOf(email)).toBe(2);
  });

  it("needs the authenticator app when the account has one", async () => {
    const email = uniqueEmail("passkey-totp");
    const first = await signIn(ctx, email);
    const enable = await call("POST", "/api/auth/two-factor/enable", first);
    const { totpURI } = enable.json() as { totpURI: string };
    const on = await call("POST", "/api/auth/two-factor/verify-totp", first, {
      code: totpCode(totpURI),
    });
    expect(on.statusCode, on.body).toBe(200);
    const cookie = updateCookies(first, on.headers["set-cookie"]);
    await age(email);
    await confirmByEmail(email, cookie);
    expect(await addPasskey(ctx, cookie)).toEqual(refused("SECOND_FACTOR_REQUIRED"));
    expect(await passkeysOf(email)).toBe(0);

    const used = await call("POST", "/api/auth/two-factor/verify-totp", cookie, {
      code: totpCode(totpURI, Date.now() + 30_000),
    });
    expect(used.statusCode, used.body).toBe(200);
    expect(await addPasskey(ctx, updateCookies(cookie, used.headers["set-cookie"]))).toEqual(ADDED);
    expect(await passkeysOf(email)).toBe(1);
  });
});

describe("the library's routes", () => {
  it("answers 404 on the ones that only its age rule guarded, however the address is written", async () => {
    const email = uniqueEmail("library-closed");
    const cookie = await signIn(ctx, email);
    const closed = [
      ["GET", "/list-sessions"],
      ["GET", "/list-sessions/"],
      ["GET", "//list-sessions"],
      ["GET", "/list%2Dsessions"],
      ["GET", "/List-Sessions"],
      ["GET", "/x/../list-sessions"],
      ["POST", "/list-sessions"],
      ["POST", "/unlink-account"],
      ["POST", "/unlink-account/"],
      ["POST", "/unlink%2Daccount"],
      ["POST", "/delete-user"],
      ["POST", "/delete-user/"],
      ["GET", "/delete-user/callback?token=x"],
    ] as const;
    for (const [method, path] of closed) {
      const response = await call(method, `/api/auth${path}`, cookie, { providerId: "google" });
      expect(response.statusCode, `${method} ${path} ${response.body}`).toBe(404);
      expect(response.body, path).not.toContain("token");
    }
    expect((await call("GET", "/api/v1/me", cookie)).statusCode).toBe(200);
  });

  it("leaves open the ones reviewed here, and only adding a passkey used the age rule", () => {
    interface Route {
      path?: string;
      options?: {
        method?: string | string[];
        use?: unknown[];
        metadata?: { SERVER_ONLY?: boolean };
      };
    }
    const { api } = ctx.app.get<GuideskAuth>(AUTH_INSTANCE);
    // The library's router serves everything with a path that isn't marked as server only.
    const open = (Object.values(api) as unknown as Route[]).filter(
      ({ path, options }) =>
        path && !options?.metadata?.SERVER_ONLY && !DISABLED_AUTH_PATHS.includes(path),
    );
    const named = (routes: Route[]) =>
      routes.map(({ path, options }) => `${[options?.method].flat().join("|")} ${path}`).sort();
    // A new line here comes from an update of the library. Before adding it: who can call it, and
    // does it need the identity step (FACTOR_PATHS) or to be closed (DISABLED_AUTH_PATHS)? The two
    // of /delete-user answer 404 because that option is off, as the test above checks.
    expect(named(open)).toEqual([
      "GET /account-info",
      "GET /delete-user/callback",
      "GET /error",
      "GET /list-accounts",
      "GET /ok",
      "GET /passkey/generate-authenticate-options",
      "GET /passkey/generate-register-options",
      "GET /passkey/list-user-passkeys",
      "GET /reset-password/:token",
      "GET /verify-email",
      "GET|POST /callback/:id",
      "GET|POST /get-session",
      "POST /change-email",
      "POST /change-password",
      "POST /delete-user",
      "POST /email-otp/send-verification-otp",
      "POST /get-access-token",
      "POST /passkey/delete-passkey",
      "POST /passkey/update-passkey",
      "POST /passkey/verify-authentication",
      "POST /passkey/verify-registration",
      "POST /refresh-token",
      "POST /request-password-reset",
      "POST /reset-password",
      "POST /send-verification-email",
      "POST /sign-in/email",
      "POST /sign-in/email-otp",
      "POST /sign-in/social",
      "POST /sign-out",
      "POST /sign-up/email",
      "POST /two-factor/disable",
      "POST /two-factor/enable",
      "POST /two-factor/generate-backup-codes",
      "POST /two-factor/verify-backup-code",
      "POST /two-factor/verify-totp",
      "POST /update-session",
      "POST /verify-password",
    ]);
    expect(
      named(open.filter((route) => route.options?.use?.includes(freshSessionMiddleware))),
    ).toEqual(["GET /passkey/generate-register-options", "POST /passkey/verify-registration"]);
  });
});
