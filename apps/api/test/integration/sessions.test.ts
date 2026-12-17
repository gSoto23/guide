import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from "vitest";
import type { OpenSessions } from "@guidesk/contracts";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { createTestApp, PORTAL_URL, updateCookies } from "./test-app.js";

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

afterEach(() => {
  vi.useRealTimers();
});

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

async function probe(cookie: string) {
  return (await ctx.fastify.inject({ method: "GET", url: "/api/probe", headers: { cookie } }))
    .statusCode;
}

const call = (method: "GET" | "DELETE", url: string, cookie: string) =>
  ctx.fastify.inject({ method, url, headers: { origin: PORTAL_URL, cookie } });

async function list(cookie: string) {
  const response = await call("GET", "/api/v1/me/sessions", cookie);
  expect(response.statusCode, response.body).toBe(200);
  expect(response.headers["cache-control"]).toBe("no-store");
  return (response.json() as OpenSessions).sessions;
}

const currentId = async (cookie: string) => (await list(cookie)).find((s) => s.current)!.id;

/** How many times the person's log says a session was closed. */
async function logged(email: string, type: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM security_event e JOIN "user" u ON u.id = e.actor_user_id
      WHERE u.email = $1 AND e.type = $2`,
    [email, type],
  );
  return rows[0]!.n;
}

describe("the open sessions (spec 038 FR-050 to FR-052)", () => {
  it("lists them whatever the age of the sign-in, with no token, address or device hash", async () => {
    const email = uniqueEmail("sessions-list");
    const phone = await signIn(ctx, email);
    const laptop = await signIn(ctx, email);
    await db.query(
      `UPDATE session SET created_at = now() - interval '2 days',
              ip_address = '203.0.113.7', device_id_hash = 'hash-of-the-device',
              user_agent = 'Mozilla/5.0 (Linux; Android 15) Chrome/131.0.0.0 Mobile Safari/537.36'
        WHERE user_id = (SELECT id FROM "user" WHERE email = $1)`,
      [email],
    );
    await db.query(`UPDATE session SET updated_at = now() - interval '1 hour' WHERE id = $1`, [
      await currentId(laptop),
    ]);
    const response = await call("GET", "/api/v1/me/sessions", laptop);
    const { sessions } = response.json() as OpenSessions;
    // This one first, though the other was active later.
    expect(sessions.map((s) => s.current)).toEqual([true, false]);
    expect(sessions[1]!.id).toBe(await currentId(phone));
    for (const session of sessions) {
      expect(Object.keys(session).sort()).toEqual([
        "approxLocation",
        "browser",
        "current",
        "id",
        "lastActiveAt",
        "os",
      ]);
      expect(session).toMatchObject({ browser: "Chrome", os: "Android" });
    }
    const { rows } = await db.query<{ token: string }>(
      `SELECT token FROM session WHERE user_id = (SELECT id FROM "user" WHERE email = $1)`,
      [email],
    );
    for (const secret of [...rows.map((row) => row.token), "203.0.113.7", "hash-of", "Mozilla"]) {
      expect(response.body).not.toContain(secret);
    }
  });

  it("leaves out a session that no longer works: expired, or over 30 days from its sign-in", async () => {
    const email = uniqueEmail("sessions-old");
    const [idle, old, mine] = [
      await signIn(ctx, email),
      await signIn(ctx, email),
      await signIn(ctx, email),
    ];
    const [idleId, oldId] = [await currentId(idle), await currentId(old)];
    await db.query(`UPDATE session SET expires_at = now() - interval '1 minute' WHERE id = $1`, [
      idleId,
    ]);
    await db.query(`UPDATE session SET created_at = now() - interval '31 days' WHERE id = $1`, [
      oldId,
    ]);
    expect((await list(mine)).map((s) => s.current)).toEqual([true]);
    expect((await call("DELETE", `/api/v1/me/sessions/${oldId}`, mine)).statusCode).toBe(404);
  });

  it("closes nothing without a recent identity step (AC-SEC-002)", async () => {
    const email = uniqueEmail("sessions-step");
    const phone = await signIn(ctx, email);
    const laptop = await signIn(ctx, email);
    const phoneId = await currentId(phone);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(Date.now() + 11 * MINUTE));
    for (const url of [`/api/v1/me/sessions/${phoneId}`, "/api/v1/me/sessions"]) {
      const refused = await call("DELETE", url, laptop);
      expect(refused.statusCode).toBe(403);
      expect(refused.json()).toMatchObject({ code: "step_up_required", methods: ["email_otp"] });
    }
    expect(await probe(phone)).toBe(200);
    expect(await logged(email, "session.revoked")).toBe(0);
    expect(await logged(email, "sessions.revoked_all")).toBe(0);
  });

  it("closes one by its id, refused on its next request, and keeps the rest", async () => {
    const email = uniqueEmail("sessions-one");
    const [phone, tablet, laptop] = [
      await signIn(ctx, email),
      await signIn(ctx, email),
      await signIn(ctx, email),
    ];
    const url = `/api/v1/me/sessions/${await currentId(phone)}`;
    expect((await call("DELETE", url, laptop)).statusCode).toBe(204);
    expect(await probe(phone)).toBe(401);
    expect(await probe(tablet)).toBe(200);
    expect(await probe(laptop)).toBe(200);
    expect((await call("DELETE", url, laptop)).statusCode).toBe(404);
    expect(await logged(email, "session.revoked")).toBe(1);
  });

  it("refuses the current session, and another person's like an unknown one (AC-SEC-001)", async () => {
    const mine = await signIn(ctx, uniqueEmail("sessions-mine"));
    const theirs = await signIn(ctx, uniqueEmail("sessions-theirs"));
    const own = await call("DELETE", `/api/v1/me/sessions/${await currentId(mine)}`, mine);
    expect(own.statusCode).toBe(409);
    expect(await probe(mine)).toBe(200);
    const answers = [];
    for (const id of [await currentId(theirs), "00000000-0000-4000-8000-000000000000"]) {
      const response = await call("DELETE", `/api/v1/me/sessions/${id}`, mine);
      answers.push([response.statusCode, (response.json() as { code: string }).code]);
    }
    expect(answers).toEqual(Array(2).fill([404, "not_found"]));
    expect((await call("DELETE", "/api/v1/me/sessions/x", mine)).statusCode).toBe(422);
    expect(await probe(theirs)).toBe(200);
  });

  it("closes all the others and keeps the one that asks", async () => {
    const email = uniqueEmail("sessions-others");
    const [phone, tablet, laptop] = [
      await signIn(ctx, email),
      await signIn(ctx, email),
      await signIn(ctx, email),
    ];
    const stranger = await signIn(ctx, uniqueEmail("sessions-stranger"));
    expect((await call("DELETE", "/api/v1/me/sessions", laptop)).statusCode).toBe(204);
    expect(await probe(phone)).toBe(401);
    expect(await probe(tablet)).toBe(401);
    expect(await probe(laptop)).toBe(200);
    expect(await probe(stranger)).toBe(200);
    // Nothing left to close: nothing more in the log.
    expect((await call("DELETE", "/api/v1/me/sessions", laptop)).statusCode).toBe(204);
    expect(await logged(email, "sessions.revoked_all")).toBe(1);
  });

  it("needs a session, and the library's own session routes are closed", async () => {
    for (const method of ["GET", "DELETE"] as const) {
      expect((await call(method, "/api/v1/me/sessions", "")).statusCode).toBe(401);
    }
    const cookie = await signIn(ctx, uniqueEmail("sessions-library"));
    expect((await call("GET", "/api/auth/list-sessions", cookie)).statusCode).toBe(404);
    for (const path of ["revoke-session", "revoke-sessions", "revoke-other-sessions"]) {
      const response = await ctx.fastify.inject({
        method: "POST",
        url: `/api/auth/${path}`,
        headers: { origin: PORTAL_URL, cookie, "content-type": "application/json" },
        payload: { token: "x" },
      });
      expect(response.statusCode, path).toBe(404);
    }
    expect(await probe(cookie)).toBe(200);
  });
});

interface TestPasskey {
  id: string;
  key: KeyObject;
}

/** A passkey of `email` whose private key the test holds. */
async function passkeyOf(email: string): Promise<TestPasskey> {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const { x, y } = publicKey.export({ format: "jwk" });
  // The key as COSE: EC2, ES256, P-256 and the two coordinates.
  const cose = Buffer.concat([
    Buffer.from("a5010203262001215820", "hex"),
    Buffer.from(x!, "base64url"),
    Buffer.from("225820", "hex"),
    Buffer.from(y!, "base64url"),
  ]);
  const id = randomBytes(16).toString("base64url");
  await db.query(
    `INSERT INTO passkey (id, public_key, user_id, credential_id, counter, device_type, backed_up)
     SELECT $2, $3, id, $2, 0, 'singleDevice', false FROM "user" WHERE email = $1`,
    [email, id, cose.toString("base64")],
  );
  return { id, key: privateKey };
}

/** Signs in with the passkey from a browser holding `cookie`, and returns that browser's cookies. */
async function usePasskey(cookie: string, passkey: TestPasskey): Promise<string> {
  const sha = (data: Buffer | string) => createHash("sha256").update(data).digest();
  const asked = await call("GET", "/api/auth/passkey/generate-authenticate-options", cookie);
  const { challenge, rpId } = asked.json() as { challenge: string; rpId: string };
  const client = Buffer.from(
    JSON.stringify({ type: "webauthn.get", challenge, origin: PORTAL_URL, crossOrigin: false }),
  );
  // The site, "the person is there and was verified", and the use counter.
  const data = Buffer.concat([sha(rpId), Buffer.from([5, 0, 0, 0, 1])]);
  const jar = updateCookies(cookie, asked.headers["set-cookie"]);
  const verified = await ctx.fastify.inject({
    method: "POST",
    url: "/api/auth/passkey/verify-authentication",
    headers: { origin: PORTAL_URL, cookie: jar, "content-type": "application/json" },
    payload: {
      response: {
        id: passkey.id,
        rawId: passkey.id,
        type: "public-key",
        clientExtensionResults: {},
        response: {
          clientDataJSON: client.toString("base64url"),
          authenticatorData: data.toString("base64url"),
          signature: sign("sha256", Buffer.concat([data, sha(client)]), passkey.key).toString(
            "base64url",
          ),
        },
      },
    },
  });
  expect(verified.statusCode, verified.body).toBe(200);
  return updateCookies(jar, verified.headers["set-cookie"]);
}

describe("a passkey on a browser that is already signed in (FR-063)", () => {
  it("replaces that browser's session and keeps the person's others", async () => {
    const email = uniqueEmail("sessions-passkey");
    const phone = await signIn(ctx, email);
    const before = await signIn(ctx, email);
    const passkey = await passkeyOf(email);
    const phoneId = await currentId(phone);
    const after = await usePasskey(before, passkey);
    expect(await probe(before)).toBe(401);
    expect(await probe(after)).toBe(200);
    const sessions = await list(after);
    expect(sessions).toHaveLength(2);
    expect(sessions[0]!.current).toBe(true);
    expect(sessions[1]!.id).toBe(phoneId);
    // The step counts, so the phone closes; replacing the old session is not a closing.
    expect((await call("DELETE", `/api/v1/me/sessions/${phoneId}`, after)).statusCode).toBe(204);
    expect(await list(after)).toHaveLength(1);
    expect(await logged(email, "session.revoked")).toBe(1);
  });

  it("closes nothing when the passkey is another person's, or it isn't accepted", async () => {
    const email = uniqueEmail("sessions-passkey-mine");
    const other = uniqueEmail("sessions-passkey-other");
    const mine = await signIn(ctx, email);
    const theirs = await signIn(ctx, other);
    const passkey = await passkeyOf(other);
    const after = await usePasskey(mine, passkey);
    expect(await probe(mine)).toBe(200);
    expect(await probe(theirs)).toBe(200);
    expect(await list(after)).toHaveLength(2);

    const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const own = await passkeyOf(email);
    await expect(usePasskey(mine, { id: own.id, key: privateKey })).rejects.toThrow();
    expect(await probe(mine)).toBe(200);
    expect(await list(mine)).toHaveLength(1);
  });

  it("only signs in when the browser had no session", async () => {
    const email = uniqueEmail("sessions-passkey-new");
    const laptop = await signIn(ctx, email);
    const after = await usePasskey("", await passkeyOf(email));
    expect(await probe(laptop)).toBe(200);
    expect(await list(after)).toHaveLength(2);
  });
});

describe("how long a session lasts (T051, FR-015)", () => {
  it("expires after 7 days without use", async () => {
    const cookie = await signIn(ctx, uniqueEmail("idle"));
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(Date.now() + 8 * DAY));
    expect(await probe(cookie)).toBe(401);
  });

  it("expires 30 days after sign-in even with daily use (T060)", async () => {
    const cookie = await signIn(ctx, uniqueEmail("absolute"));
    const start = Date.now();
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let day = 1; day <= 29; day += 1) {
      vi.setSystemTime(new Date(start + day * DAY));
      expect(await probe(cookie)).toBe(200);
    }
    vi.setSystemTime(new Date(start + 31 * DAY));
    expect(await probe(cookie)).toBe(401);
  });
});
