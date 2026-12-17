import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { JobQueueService } from "../../src/jobs/job-queue.service.js";
import { signIn, systemQuery, totpCode, uniqueEmail } from "./helpers.js";
import { createTestApp, PORTAL_URL, updateCookies } from "./test-app.js";

/**
 * Spec 038 FR-060: every change of a sign-in factor, new recovery codes included, is in the security
 * log with its device and approximate place, and emails the account's owner once.
 */
const EDGE = {
  "x-guidesk-edge": "edge-test-".padEnd(32, "x"),
  "cloudfront-viewer-city": "Samara",
  "cloudfront-viewer-country": "CR",
  "user-agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
};
const NEW_CODES = "/api/auth/two-factor/generate-backup-codes";

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"), { EDGE_SHARED_SECRET: EDGE["x-guidesk-edge"] });
  db = systemQuery(inject("databaseUrl"));
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const post = (url: string, cookie: string, payload: object = {}) =>
  ctx.fastify.inject({
    method: "POST",
    url,
    headers: { ...EDGE, origin: PORTAL_URL, cookie, "content-type": "application/json" },
    payload,
  });

/** Signs in and turns the authenticator app on. `stepUp` confirms with the app's next code. */
async function withApp(prefix: string) {
  const email = uniqueEmail(prefix);
  let cookie = await signIn(ctx, email);
  const { totpURI } = (await post("/api/auth/two-factor/enable", cookie)).json() as {
    totpURI: string;
  };
  const verified = await post("/api/auth/two-factor/verify-totp", cookie, {
    code: totpCode(totpURI),
  });
  expect(verified.statusCode, verified.body).toBe(200);
  cookie = updateCookies(cookie, verified.headers["set-cookie"]);
  const stepUp = async () => {
    const code = totpCode(totpURI, Date.now() + 30_000);
    const response = await post("/api/auth/two-factor/verify-totp", cookie, { code });
    expect(response.statusCode, response.body).toBe(200);
  };
  return { email, cookie, stepUp };
}

const changes = async (email: string) =>
  (
    await db.query<{ type: string; device: string | null; place: string | null; metadata: object }>(
      `SELECT e.type, e.user_agent_family AS device, e.approx_location AS place, e.metadata
         FROM security_event e JOIN "user" u ON u.id = e.actor_user_id
        WHERE u.email = $1
          AND e.type IN ('mfa.enrolled', 'mfa.removed', 'passkey.removed', 'recovery_codes.regenerated')
        ORDER BY e.occurred_at, e.id`,
      [email],
    )
  ).rows;

const notices = async (email: string) =>
  (
    await db.query<{ text: string; html: string }>(
      `SELECT data->>'text' AS text, data->>'html' AS html FROM pgboss.job
        WHERE name = 'email.send' AND data->>'to' = $1 AND data->>'template' = 'auth.mfa_changed'
        ORDER BY created_on`,
      [email],
    )
  ).rows;

describe("changes of a sign-in factor (spec 038 FR-060)", () => {
  it("logs each one with its device and place, and sends one email for each", async () => {
    const { email, cookie, stepUp } = await withApp("factor-notice");
    // Turning the app on gives the first codes: one line and one email, for the app.
    expect((await changes(email)).map(({ type }) => type)).toEqual(["mfa.enrolled"]);
    expect(await notices(email)).toHaveLength(1);

    await stepUp();
    expect((await post(NEW_CODES, cookie)).statusCode).toBe(200);
    await db.query(
      `INSERT INTO passkey (id, public_key, user_id, credential_id, counter, device_type, backed_up)
       SELECT 'pk-' || id, 'k', id, 'c-' || id, 0, 'singleDevice', false FROM "user" WHERE email = $1`,
      [email],
    );
    const [key] = (
      await db.query<{ id: string }>(
        `SELECT p.id FROM passkey p JOIN "user" u ON u.id = p.user_id WHERE u.email = $1`,
        [email],
      )
    ).rows;
    const removed = await post("/api/auth/passkey/delete-passkey", cookie, { id: key!.id });
    expect(removed.statusCode, removed.body).toBe(200);
    expect((await post("/api/auth/two-factor/disable", cookie)).statusCode).toBe(200);

    const from = { device: "Chrome on macOS", place: "Samara, CR", metadata: {} };
    expect(await changes(email)).toEqual([
      { type: "mfa.enrolled", ...from },
      { type: "recovery_codes.regenerated", ...from },
      { type: "passkey.removed", ...from },
      { type: "mfa.removed", ...from },
    ]);
    expect(await notices(email)).toHaveLength(4);
  });

  it("never writes a recovery code in the log or the email", async () => {
    const { email, cookie, stepUp } = await withApp("factor-codes");
    await stepUp();
    const { backupCodes } = (await post(NEW_CODES, cookie)).json() as { backupCodes: string[] };
    expect(backupCodes.length).toBeGreaterThan(0);
    const [, notice] = await notices(email);
    expect(notice!.text).toMatch(/códigos de recuperación nuevos|New recovery codes/);
    const written = JSON.stringify([await changes(email), await notices(email)]);
    for (const code of backupCodes) expect(written).not.toContain(code);
  });

  it("keeps the new codes and the log's line when the email can't be queued", async () => {
    const { email, cookie, stepUp } = await withApp("factor-no-email");
    await stepUp();
    vi.spyOn(ctx.app.get(JobQueueService), "send").mockRejectedValue(new Error("queue is down"));
    expect((await post(NEW_CODES, cookie)).statusCode).toBe(200);
    expect((await changes(email)).map(({ type }) => type)).toEqual([
      "mfa.enrolled",
      "recovery_codes.regenerated",
    ]);
    expect(await notices(email)).toHaveLength(1);
  });

  it("says nothing when the new codes are refused", async () => {
    const { email, cookie } = await withApp("factor-refused");
    // Turning the app on is no identity step, and the email code isn't the second factor.
    expect((await post(NEW_CODES, cookie)).statusCode).toBe(403);
    expect((await changes(email)).map(({ type }) => type)).toEqual(["mfa.enrolled"]);
    expect(await notices(email)).toHaveLength(1);
  });
});
