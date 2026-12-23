import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { api } from "./invitation-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * The portal's server reads `/api/v1/me` and a page's data with the host's session cookie, and
 * drops whatever the answer sets (spec 042 FR-009). So that read must never be what signs a host
 * out or shortens a session: when the session is due for renewal, `/api/v1/*` renews it in the
 * database only, and sends no cookie that would be lost.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
const DAY = 24 * 60 * 60 * 1000;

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

async function expiresAt(email: string): Promise<number> {
  const { rows } = await db.query<{ expires_at: Date }>(
    `SELECT s.expires_at FROM "session" s JOIN "user" u ON u.id = s.user_id WHERE u.email = $1`,
    [email],
  );
  expect(rows, "one session for the account").toHaveLength(1);
  return rows[0]!.expires_at.getTime();
}

describe("a session read by the portal's server (spec 042 FR-009)", () => {
  it("is renewed without a cookie the server would drop, and the old cookie keeps working", async () => {
    const email = uniqueEmail("renewal");
    const cookie = await signIn(ctx, email);
    const before = await expiresAt(email);

    // Two days on: past the one-day renewal age, inside the seven-day life.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(Date.now() + 2 * DAY));
    const me = await api(ctx, "GET", "/api/v1/me", cookie);
    expect(me.statusCode, me.body).toBe(200);
    expect(me.headers["set-cookie"]).toBeUndefined();
    const renewed = await expiresAt(email);
    expect(renewed).toBeGreaterThan(before);

    // The browser still holds the first cookie, and it still signs the host in.
    const again = await api(ctx, "GET", "/api/v1/me", cookie);
    expect(again.statusCode, again.body).toBe(200);
    expect(await expiresAt(email)).toBeGreaterThanOrEqual(renewed);
  });
});
