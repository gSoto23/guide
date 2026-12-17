import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { FACTOR_PATHS, SECOND_FACTOR_PATHS } from "../../src/auth/auth-events.js";
import { signIn, systemQuery, totpCode, uniqueEmail } from "./helpers.js";
import { createTestApp, PORTAL_URL, updateCookies } from "./test-app.js";

/**
 * A session cookie is the same session however its header is written: the rules on sign-in factors,
 * the lockout and the 30-day limit hold for each form the library reads (FR-011, FR-015,
 * AC-SEC-001), and those endpoints refuse a request with no session.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
const MINUTE = 60 * 1000;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

afterEach(() => {
  vi.useRealTimers();
});

const NAME = "guidesk.session_token";
const rewrite = (write: (value: string) => string) => (cookie: string) => {
  const parts = cookie.split("; ");
  const index = parts.findIndex((part) => part.startsWith(`${NAME}=`));
  expect(index, "the sign-in gave a session cookie").toBeGreaterThanOrEqual(0);
  parts[index] = write(parts[index]!.slice(NAME.length + 1));
  return parts.join("; ");
};
const FORMS: [string, (cookie: string) => string][] = [
  ["as the browser sends it", (cookie) => cookie],
  ["a space before the equals sign", rewrite((value) => `${NAME} =${value}`)],
  ["a tab before the equals sign", rewrite((value) => `${NAME}\t=${value}`)],
  ["a space after the equals sign", rewrite((value) => `${NAME}= ${value}`)],
  ["a quoted value", rewrite((value) => `${NAME}="${value}"`)],
  ["a space and a quoted value", rewrite((value) => `${NAME} = "${value}"`)],
];

/** Each endpoint with a body it accepts, so a refusal comes from the rule and not from the body. */
const BODIES: Record<string, object> = {
  "/passkey/delete-passkey": { id: "unknown" },
  "/passkey/verify-registration": { response: {} },
  "/two-factor/verify-totp": { code: "000000" },
  "/two-factor/verify-backup-code": { code: "aaaaa-aaaaa" },
};

function call(path: string, cookie: string, payload: object = BODIES[path] ?? {}) {
  const get = path === "/passkey/generate-register-options" || path === "/get-session";
  return ctx.fastify.inject({
    method: get ? "GET" : "POST",
    url: `/api/auth${path}`,
    headers: {
      origin: PORTAL_URL,
      cookie,
      ...(get ? {} : { "content-type": "application/json" }),
    },
    ...(get ? {} : { payload }),
  });
}

async function withTotp(prefix: string) {
  const email = uniqueEmail(prefix);
  const first = await signIn(ctx, email);
  const enable = await call("/two-factor/enable", first);
  expect(enable.statusCode, enable.body).toBe(200);
  const { totpURI } = enable.json() as { totpURI: string };
  const verify = await call("/two-factor/verify-totp", first, { code: totpCode(totpURI) });
  expect(verify.statusCode, verify.body).toBe(200);
  return { email, cookie: updateCookies(first, verify.headers["set-cookie"]), totpURI };
}

/** What the factor endpoints could change for a user. */
async function factorsOf(email: string) {
  const { rows } = await db.query(
    `SELECT u.two_factor_enabled, t.secret, t.backup_codes,
            (SELECT count(*)::int FROM passkey p WHERE p.user_id = u.id) AS passkeys,
            (SELECT count(*)::int FROM session s WHERE s.user_id = u.id) AS sessions
       FROM "user" u LEFT JOIN two_factor t ON t.user_id = u.id WHERE u.email = $1`,
    [email],
  );
  return rows;
}

describe.each(FORMS)("a session cookie with %s", (_form, write) => {
  it("is read as the session", async () => {
    const email = uniqueEmail("form");
    const cookie = write(await signIn(ctx, email));
    const session = await call("/get-session", cookie);
    expect(session.statusCode, session.body).toBe(200);
    expect(session.json()).toMatchObject({ user: { email } });
  });

  it("needs the identity step on every factor endpoint", async () => {
    const { email, cookie } = await withTotp("form-stale");
    const before = await factorsOf(email);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(Date.now() + 11 * MINUTE));
    for (const path of FACTOR_PATHS) {
      const response = await call(path, write(cookie));
      expect(response.statusCode, `${path} ${response.body}`).toBe(403);
      expect(response.json(), path).toMatchObject({ code: "STEP_UP_REQUIRED" });
    }
    expect(await factorsOf(email)).toEqual(before);
  });

  it("needs the second factor when the user has one", async () => {
    const { email } = await withTotp("form-second");
    const emailOnly = write(await signIn(ctx, email));
    const before = await factorsOf(email);
    for (const path of FACTOR_PATHS) {
      const response = await call(path, emailOnly);
      expect(response.statusCode, `${path} ${response.body}`).toBe(403);
      expect(response.json(), path).toMatchObject({ code: "SECOND_FACTOR_REQUIRED" });
    }
    expect(await factorsOf(email)).toEqual(before);
  });

  it("counts wrong codes toward the lockout, which then refuses both checks", async () => {
    const { cookie, totpURI } = await withTotp("form-lock");
    for (let i = 0; i < 5; i += 1) {
      expect((await call("/two-factor/verify-totp", write(cookie))).statusCode).toBe(401);
    }
    const right = { code: totpCode(totpURI, Date.now() + 30_000) };
    expect((await call("/two-factor/verify-totp", write(cookie), right)).statusCode).toBe(429);
    for (const path of SECOND_FACTOR_PATHS) {
      expect((await call(path, write(cookie))).statusCode, path).toBe(429);
    }
  });

  it("refuses an authenticator code that was already used", async () => {
    const { cookie, totpURI } = await withTotp("form-used");
    const code = { code: totpCode(totpURI, Date.now() + 30_000) };
    expect((await call("/two-factor/verify-totp", cookie, code)).statusCode).toBe(200);
    const again = await call("/two-factor/verify-totp", write(cookie), code);
    expect(again.statusCode, again.body).toBe(401);
    expect(again.json()).toMatchObject({ code: "INVALID_CODE" });
  });

  it("ends 30 days after the sign-in on the library's endpoints too", async () => {
    const aged = async () => {
      const email = uniqueEmail("form-old");
      const cookie = write(await signIn(ctx, email));
      await db.query(
        `UPDATE session SET created_at = now() - interval '31 days'
          WHERE user_id = (SELECT id FROM "user" WHERE email = $1)`,
        [email],
      );
      return cookie;
    };
    for (const path of [...FACTOR_PATHS, ...SECOND_FACTOR_PATHS]) {
      const response = await call(path, await aged());
      expect(response.statusCode, `${path} ${response.body}`).toBe(401);
      expect(response.json(), path).toMatchObject({ code: "SESSION_EXPIRED" });
    }
    const read = await call("/get-session", await aged());
    expect(read.statusCode).toBe(200);
    expect(read.json()).toBeNull();
  });
});

describe("a request with no session", () => {
  it.each([
    ["no cookie", ""],
    ["another cookie", "other=1"],
    ["a session cookie nobody has", `${NAME}=unknown.signature`],
    ["an empty session cookie", `${NAME}=`],
  ])("is refused on the factor and second-factor endpoints: %s", async (_what, cookie) => {
    for (const path of [...FACTOR_PATHS, ...SECOND_FACTOR_PATHS]) {
      const response = await call(path, cookie);
      expect(response.statusCode, `${path} ${response.body}`).toBe(401);
      expect(response.json(), path).toMatchObject({ code: "UNAUTHORIZED" });
    }
  });

  it("still reads an empty session, and can sign in", async () => {
    const read = await call("/get-session", "");
    expect(read.statusCode).toBe(200);
    expect(read.json()).toBeNull();
    const cookie = await signIn(ctx, uniqueEmail("form-none"));
    expect((await call("/get-session", cookie)).json()).not.toBeNull();
  });

  it("refuses a session that was signed out", async () => {
    const cookie = await signIn(ctx, uniqueEmail("form-out"));
    expect((await call("/sign-out", cookie)).statusCode).toBe(200);
    for (const path of [...FACTOR_PATHS, ...SECOND_FACTOR_PATHS]) {
      expect((await call(path, cookie)).statusCode, path).toBe(401);
    }
  });
});
