import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import type { StaffInvitationView, StaffUsers } from "@guidesk/contracts";
import { adminCall, setAssurance, staffAccount } from "./admin-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { createTestApp, PORTAL_URL } from "./test-app.js";

/**
 * «Usuarios» (spec 039, design D1 as the auditor approved it): the master alone invites and removes
 * administrators, each change with its own passkey confirmation; an invited account becomes staff
 * at its first admin request, with a verified email, within 7 days; removal ends every session;
 * events and the admin log keep ids and status, never an email. Fictional accounts only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
type Staff = Awaited<ReturnType<typeof staffAccount>>;
let master: Staff;
let other: Staff;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  master = await staffAccount(ctx, db, { passkey: true });
  other = await staffAccount(ctx, db, { passkey: true });
  // The terminal command's effect (packages/db staff:master, tested there).
  await db.query(`UPDATE "user" SET is_master = false WHERE is_master`);
  await db.query(`UPDATE "user" SET is_master = true WHERE id = $1`, [master.userId]);
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

/** A new passkey confirmation for the session, newer than any change made so far. */
let confirmations = 0;
async function confirm(staff: Staff): Promise<void> {
  confirmations += 1;
  await setAssurance(db, staff.email, "passkey", `${60 - confirmations} seconds`);
}

beforeEach(async () => {
  await db.query(`DELETE FROM rate_limit_bucket WHERE key LIKE 'staff-change:%'`);
});

const invite = (staff: Staff, email: string) =>
  adminCall(ctx, staff.cookie, "POST", "/users", { email });

async function users(staff: Staff): Promise<StaffUsers> {
  const response = await adminCall(ctx, staff.cookie, "GET", "/users");
  expect(response.statusCode, response.body).toBe(200);
  return response.json<StaffUsers>();
}

async function recordsOf(targetId: string) {
  const events = await db.query<{ type: string; actor: string | null; metadata: object }>(
    `SELECT type, actor_user_id AS actor, metadata FROM security_event
      WHERE target_id = $1 ORDER BY occurred_at, id`,
    [targetId],
  );
  const log = await db.query<{
    action: string;
    staff: string | null;
    before: object;
    after: object;
  }>(
    `SELECT action, staff_user_id AS staff, before, after FROM admin_action
      WHERE target_id = $1 ORDER BY created_at, id`,
    [targetId],
  );
  return { events: events.rows, log: log.rows };
}

describe("«Usuarios» (spec 039)", () => {
  it("shows every administrator the list, and only the master can change it", async () => {
    const asMaster = await users(master);
    expect(asMaster.canManage).toBe(true);
    expect(asMaster.administrators[0]).toMatchObject({ userId: master.userId, master: true });
    expect(asMaster.administrators.map((admin) => admin.userId)).toContain(other.userId);
    const asOther = await users(other);
    expect(asOther.canManage).toBe(false);
    expect(asOther.masterName).toBe(asMaster.masterName);

    await confirm(other);
    const email = uniqueEmail("not-by-other");
    const attempts = [
      await invite(other, email),
      await adminCall(ctx, other.cookie, "DELETE", `/users/${master.userId}`),
      await adminCall(ctx, other.cookie, "DELETE", `/users/invitations/${crypto.randomUUID()}`),
    ];
    for (const attempt of attempts) {
      expect(attempt.statusCode, attempt.body).toBe(403);
      expect(attempt.json()).toMatchObject({ code: "master_required" });
    }
    expect((await users(master)).invitations.map((row) => row.email)).not.toContain(email);
  });

  it("invites an email once, mails that address only, and records no email", async () => {
    await confirm(master);
    const email = uniqueEmail("invited");
    const response = await invite(master, `  ${email.toUpperCase()} `);
    expect(response.statusCode, response.body).toBe(201);
    const invitation = response.json<StaffInvitationView>();
    expect(invitation).toMatchObject({ email, expired: false });

    await confirm(master);
    expect((await invite(master, email)).json()).toMatchObject({ code: "already_invited" });
    await confirm(master);
    expect((await invite(master, other.email)).json()).toMatchObject({ code: "already_admin" });

    const { rows: mails } = await db.query<{ to: string; text: string }>(
      `SELECT data->>'to' AS to, data->>'text' AS text FROM pgboss.job
        WHERE name = 'email.send' AND data->>'template' = 'network.staff_invitation'
          AND data->>'to' = $1`,
      [email],
    );
    expect(mails).toHaveLength(1);
    expect(mails[0]!.text).toContain(`${PORTAL_URL}/es/sign-in?to=admin`);
    const records = await recordsOf(invitation.id);
    expect(records.events).toEqual([{ type: "staff.invited", actor: master.userId, metadata: {} }]);
    expect(records.log).toEqual([
      { action: "staff.invited", staff: master.userId, before: null, after: { status: "pending" } },
    ]);
  });

  it("uses up one passkey confirmation per change, also for two changes sent together", async () => {
    await confirm(master);
    const first = await invite(master, uniqueEmail("one"));
    expect(first.statusCode, first.body).toBe(201);
    const second = await invite(master, uniqueEmail("two"));
    expect(second.statusCode).toBe(403);
    expect(second.json()).toMatchObject({ code: "step_up_required" });

    await confirm(master);
    const together = await Promise.all([
      invite(master, uniqueEmail("together-a")),
      invite(master, uniqueEmail("together-b")),
    ]);
    expect(together.map((response) => response.statusCode).sort()).toEqual([201, 403]);
  });

  it("makes an invited account staff at its first admin request, with no host workspace", async () => {
    await confirm(master);
    const email = uniqueEmail("new-admin");
    expect((await invite(master, email)).statusCode).toBe(201);
    const cookie = await signIn(ctx, email);
    // Staff now; without a passkey the existing rule asks for one.
    const first = await adminCall(ctx, cookie, "GET", "/me");
    expect(first.json()).toMatchObject({ code: "passkey_required" });
    const { rows } = await db.query<{ id: string; is_staff: boolean; workspaces: number }>(
      `SELECT u.id, u.is_staff,
              (SELECT count(*)::int FROM membership m WHERE m.user_id = u.id) AS workspaces
         FROM "user" u WHERE u.email = $1`,
      [email],
    );
    expect(rows[0]).toMatchObject({ is_staff: true, workspaces: 0 });
    const records = await recordsOf(rows[0]!.id);
    expect(records.events).toContainEqual({
      type: "staff.granted",
      actor: master.userId,
      metadata: {},
    });
    expect(records.log).toEqual([
      {
        action: "staff.added",
        staff: master.userId,
        before: { status: "invited" },
        after: { status: "staff" },
      },
    ]);
    const listed = (await users(master)).administrators.find(
      (admin) => admin.userId === rows[0]!.id,
    );
    expect(listed).toMatchObject({ email, master: false, addedAt: expect.any(String) });
    expect(listed?.addedBy).toBe((await users(master)).masterName);
    expect(listed?.addedBy).toBeTruthy();
  });

  it("gives nothing to an unverified email, an expired invitation or a removed one", async () => {
    const unverified = uniqueEmail("unverified");
    const expired = uniqueEmail("expired");
    const removed = uniqueEmail("removed");
    for (const email of [unverified, expired, removed]) {
      await confirm(master);
      expect((await invite(master, email)).statusCode).toBe(201);
    }
    await db.query(
      `UPDATE staff_invitation SET created_at = now() - interval '8 days' WHERE email = $1`,
      [expired],
    );
    const shown = (await users(master)).invitations.find((row) => row.email === expired);
    expect(shown?.expired).toBe(true);
    const removedId = (await users(master)).invitations.find((row) => row.email === removed)!.id;
    await confirm(master);
    const gone = await adminCall(ctx, master.cookie, "DELETE", `/users/invitations/${removedId}`);
    expect(gone.statusCode, gone.body).toBe(204);
    expect((await recordsOf(removedId)).log.at(-1)).toMatchObject({
      action: "staff.invitation_removed",
      after: { status: "removed" },
    });

    const unverifiedCookie = await signIn(ctx, unverified);
    await db.query(`UPDATE "user" SET email_verified = false WHERE email = $1`, [unverified]);
    for (const [email, cookie] of [
      [unverified, unverifiedCookie],
      [expired, await signIn(ctx, expired)],
      [removed, await signIn(ctx, removed)],
    ] as const) {
      const response = await adminCall(ctx, cookie, "GET", "/me");
      expect(response.statusCode, email).toBe(404);
    }
    const { rows } = await db.query<{ email: string; is_staff: boolean | null }>(
      `SELECT email, is_staff FROM "user" WHERE email = ANY($1)`,
      [[unverified, expired, removed]],
    );
    expect(rows.every((row) => row.is_staff !== true)).toBe(true);
    // The master can invite an expired email again.
    await confirm(master);
    expect((await invite(master, expired)).statusCode).toBe(201);
  });

  it("never removes the master, and a removed administrator loses every session at once", async () => {
    await confirm(master);
    const self = await adminCall(ctx, master.cookie, "DELETE", `/users/${master.userId}`);
    expect(self.statusCode).toBe(409);
    expect(self.json()).toMatchObject({ code: "master_protected" });

    const removed = await staffAccount(ctx, db, { passkey: true });
    const secondCookie = await signIn(ctx, removed.email);
    await confirm(master);
    const response = await adminCall(ctx, master.cookie, "DELETE", `/users/${removed.userId}`);
    expect(response.statusCode, response.body).toBe(204);
    for (const cookie of [removed.cookie, secondCookie]) {
      expect((await adminCall(ctx, cookie, "GET", "/me")).statusCode).toBe(401);
    }
    const { rows } = await db.query<{ is_staff: boolean; sessions: number }>(
      `SELECT is_staff, (SELECT count(*)::int FROM session WHERE user_id = $1) AS sessions
         FROM "user" WHERE id = $1`,
      [removed.userId],
    );
    expect(rows[0]).toEqual({ is_staff: false, sessions: 0 });
    const records = await recordsOf(removed.userId);
    expect(records.events.at(-1)).toEqual({
      type: "staff.revoked",
      actor: master.userId,
      metadata: {},
    });
    expect(records.log.at(-1)).toEqual({
      action: "staff.removed",
      staff: master.userId,
      before: { status: "staff" },
      after: { status: "removed" },
    });
  });

  it("allows 10 changes an hour per master", async () => {
    await db.query(
      `INSERT INTO rate_limit_bucket (key, window_start, count)
       VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / 3600) * 3600), 10)`,
      [`staff-change:${master.userId}`],
    );
    await confirm(master);
    const response = await invite(master, uniqueEmail("eleventh"));
    expect(response.statusCode).toBe(429);
  });

  it("keeps the master flag out of the auth library and its responses", async () => {
    const update = await ctx.fastify.inject({
      method: "POST",
      url: "/api/auth/update-user",
      headers: { origin: PORTAL_URL, cookie: other.cookie, "content-type": "application/json" },
      payload: { isMaster: true },
    });
    expect(update.statusCode).toBe(404);
    const current = await ctx.fastify.inject({
      method: "GET",
      url: "/api/auth/get-session",
      headers: { origin: PORTAL_URL, cookie: master.cookie },
    });
    expect(current.statusCode).toBe(200);
    expect(current.body).toContain(master.userId);
    expect(current.body).not.toMatch(/is_?master/i);
    const { rows } = await db.query<{ is_master: boolean }>(
      `SELECT is_master FROM "user" WHERE id = $1`,
      [other.userId],
    );
    expect(rows[0]?.is_master).toBe(false);
  });

  it("keeps every email out of the events and the admin log", async () => {
    const { rows } = await db.query<{ text: string }>(
      `SELECT metadata::text AS text FROM security_event WHERE type LIKE 'staff.%'
       UNION ALL
       SELECT coalesce(before::text, '') || coalesce(after::text, '') FROM admin_action
        WHERE action LIKE 'staff.%'`,
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((row) => row.text.includes("@"))).toEqual([]);
  });
});
