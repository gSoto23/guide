import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { MeResponse, SupportAccessView } from "@guidesk/contracts";
import { adminCall, setAssurance, staffAccount } from "./admin-helpers.js";
import { systemQuery } from "./helpers.js";
import { api } from "./invitation-helpers.js";
import {
  insertProperty,
  insertStay,
  seedTeam,
  wsApi,
  type TeamWorkspace,
} from "./property-helpers.js";
import { asSupport, enter, openAccessId, supportStaff } from "./support-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 046 part C, the access itself (FR-C01 to FR-C06, FR-C10, FR-C12, FR-C13, FR-C20, FR-C22):
 * entering needs a fresh passkey and a reason, one open access per staff member, 404 everywhere
 * without one, and the access dies at once in the API and in the database after «Salir», after
 * its 60 minutes and when the staff role is removed. Fictional accounts, example.com addresses.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let pool: pg.Pool;
let team: TeamWorkspace;
let other: TeamWorkspace;
let houseId = "";
const tag = `sa${Date.now().toString(36)}`;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  pool = new pg.Pool({ connectionString: inject("databaseUrl"), max: 2 });
  team = await seedTeam(ctx, db, `${tag}-a`);
  other = await seedTeam(ctx, db, `${tag}-b`);
  houseId = await insertProperty(db, team.workspaceId, { name: `Casa Ceiba ${tag}` });
  await insertStay(db, team.workspaceId, houseId, {
    checkInDate: "2031-02-01",
    checkoutDate: "2031-02-04",
    guestName: `Huésped ${tag}`,
  });
});

afterAll(async () => {
  await pool.end();
  await db.close();
  await ctx.app.close();
});

const entry = (cookie: string, workspaceId: string, body: object) =>
  adminCall(ctx, cookie, "POST", `/accounts/${workspaceId}/support-access`, body);

async function eventsOf(type: string, workspaceId: string) {
  const { rows } = await db.query<{
    actor_user_id: string | null;
    metadata: Record<string, unknown>;
  }>(
    `SELECT actor_user_id, metadata FROM security_event
      WHERE type = $1 AND workspace_id = $2 ORDER BY occurred_at`,
    [type, workspaceId],
  );
  return rows;
}

describe("entering an account (FR-C02, FR-C03, FR-C20, FR-C22)", () => {
  it("needs a passkey of the last 10 minutes", async () => {
    const stale = await staffAccount(ctx, db, { passkey: true, age: "11 minutes" });
    const response = await entry(stale.cookie, team.workspaceId, { reason: "Revisar la guía" });
    expect(response.statusCode, response.body).toBe(403);
    expect(response.json()).toMatchObject({ code: "step_up_required", methods: ["passkey"] });
    const emailCode = await staffAccount(ctx, db, { passkey: true });
    await setAssurance(db, emailCode.email, "email_otp", "1 minute");
    const byCode = await entry(emailCode.cookie, team.workspaceId, { reason: "Revisar la guía" });
    expect(byCode.statusCode).toBe(403);
  });

  it("counts toward the hourly limit only once the passkey check passes (spec 047 FR-B08)", async () => {
    const staff = await staffAccount(ctx, db, { passkey: true, age: "11 minutes" });
    const key = `support-entry:${staff.userId}`;
    const counted = async () =>
      (
        await db.query<{ count: number }>(
          `SELECT coalesce(sum(count), 0)::int AS count FROM rate_limit_bucket WHERE key = $1`,
          [key],
        )
      ).rows[0]!.count;
    // A stolen cookie without a fresh passkey: refused, and nothing counted.
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const response = await entry(staff.cookie, team.workspaceId, { reason: "Revisar la guía" });
      expect(response.statusCode).toBe(403);
    }
    expect(await counted()).toBe(0);
    // With the hour's 10 entries already used, a fresh passkey gets 429 and keeps its confirmation.
    await db.query(
      `INSERT INTO rate_limit_bucket (key, window_start, count)
       VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / 3600) * 3600), 10)`,
      [key],
    );
    await setAssurance(db, staff.email, "passkey", "1 minute");
    const refused = await entry(staff.cookie, team.workspaceId, { reason: "Revisar la guía" });
    expect(refused.statusCode, refused.body).toBe(429);
    expect(refused.json()).toMatchObject({ code: "rate_limited" });
    const { rows } = await db.query<{ used: Date | null }>(
      `SELECT support_entry_at AS used FROM session_assurance
        WHERE user_id = $1`,
      [staff.userId],
    );
    expect(rows.every((row) => row.used === null)).toBe(true);
    expect(await openAccessId(db, staff.userId)).toBeNull();
  });

  it("needs a reason of 3 to 200 characters", async () => {
    const staff = await supportStaff(ctx, db);
    for (const reason of ["", "ab", "x".repeat(201)]) {
      const response = await entry(staff.cookie, team.workspaceId, { reason });
      expect(response.statusCode, reason).toBe(422);
    }
    expect(await openAccessId(db, staff.userId)).toBeNull();
  });

  it("opens 60 minutes, records it for Admin and for the owner, and shows it on /me", async () => {
    const staff = await supportStaff(ctx, db);
    const before = Date.now();
    const response = await entry(staff.cookie, team.workspaceId, {
      reason: "  Ayuda con la llegada ",
    });
    expect(response.statusCode, response.body).toBe(201);
    const access = response.json<SupportAccessView>();
    expect(access.workspaceId).toBe(team.workspaceId);
    const minutes = (Date.parse(access.expiresAt) - before) / 60_000;
    expect(minutes).toBeGreaterThan(59);
    expect(minutes).toBeLessThanOrEqual(60.1);
    const id = await openAccessId(db, staff.userId);
    expect(id).toBeTruthy();

    const { rows: records } = await db.query<{
      staff_user_id: string;
      after: Record<string, unknown>;
    }>(
      `SELECT staff_user_id, after FROM admin_action WHERE action = 'support.opened' AND target_id = $1`,
      [id],
    );
    expect(records).toHaveLength(1);
    expect(records[0]!.staff_user_id).toBe(staff.userId);
    expect(records[0]!.after).toMatchObject({
      workspaceId: team.workspaceId,
      reason: "Ayuda con la llegada",
    });

    const opened = (await eventsOf("support.access_opened", team.workspaceId)).filter(
      (event) => event.metadata.supportAccessId === id,
    );
    expect(opened).toEqual([{ actor_user_id: null, metadata: { supportAccessId: id } }]);

    const me = await api(ctx, "GET", "/api/v1/me", staff.cookie);
    expect(me.json<MeResponse>().support).toEqual(access);
    // Never a membership: the team does not change.
    const { rows: members } = await db.query(
      `SELECT 1 FROM membership WHERE workspace_id = $1 AND user_id = $2`,
      [team.workspaceId, staff.userId],
    );
    expect(members).toHaveLength(0);
  });

  it("uses the passkey up, and a second entry ends the first as replaced (one open access)", async () => {
    const staff = await supportStaff(ctx, db);
    const first = await entry(staff.cookie, team.workspaceId, { reason: "Primera entrada" });
    expect(first.statusCode, first.body).toBe(201);
    const firstId = await openAccessId(db, staff.userId);
    const reused = await entry(staff.cookie, other.workspaceId, { reason: "Con la misma passkey" });
    expect(reused.statusCode).toBe(403);
    expect(reused.json()).toMatchObject({ code: "step_up_required" });

    await enter(ctx, db, staff, other.workspaceId, "Segunda entrada");
    const { rows } = await db.query<{
      id: string;
      workspace_id: string;
      end_reason: string | null;
    }>(
      `SELECT id, workspace_id, end_reason FROM support_access WHERE staff_user_id = $1 ORDER BY opened_at`,
      [staff.userId],
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ id: firstId, end_reason: "replaced" });
    expect(rows[1]).toMatchObject({ workspace_id: other.workspaceId, end_reason: null });
    const ended = (await eventsOf("support.access_ended", team.workspaceId)).filter(
      (event) => event.metadata.supportAccessId === firstId,
    );
    expect(ended).toEqual([
      {
        actor_user_id: null,
        metadata: { supportAccessId: firstId, endReason: "replaced", changed: false },
      },
    ]);
    // The database holds one open access per staff member even without the service.
    await expect(
      db.query(
        `INSERT INTO support_access (staff_user_id, workspace_id, reason, expires_at)
         VALUES ($1, $2, 'Otra a la vez', now() + interval '10 minutes')`,
        [staff.userId, team.workspaceId],
      ),
    ).rejects.toThrow(/support_access_one_open/);
  });

  it("refuses a staff member who is a member of the account, and an account pending deletion", async () => {
    const memberStaff = await supportStaff(ctx, db);
    await db.query(
      `INSERT INTO membership (workspace_id, user_id, role) VALUES ($1, $2, 'admin')`,
      [other.workspaceId, memberStaff.userId],
    );
    const member = await entry(memberStaff.cookie, other.workspaceId, { reason: "Soy miembro" });
    expect(member.statusCode).toBe(409);

    const closing = await seedTeam(ctx, db, `${tag}-c`);
    await db.query(`UPDATE workspace SET status = 'pending_deletion' WHERE id = $1`, [
      closing.workspaceId,
    ]);
    const staff = await supportStaff(ctx, db);
    const pending = await entry(staff.cookie, closing.workspaceId, { reason: "Por borrar" });
    expect(pending.statusCode).toBe(404);
  });

  it("is for staff only", async () => {
    const response = await entry(team.owner.cookie, team.workspaceId, { reason: "No soy staff" });
    expect([403, 404]).toContain(response.statusCode);
  });
});

describe("what an open access reaches (FR-C10, FR-C12)", () => {
  it("answers 404 without an access: support_access_closed for staff, not_found for anyone else", async () => {
    const staff = await supportStaff(ctx, db);
    const closed = await wsApi(ctx, staff, "GET", team.workspaceId, "/properties");
    expect(closed.statusCode).toBe(404);
    expect(closed.json()).toMatchObject({ code: "support_access_closed" });
    const stranger = await wsApi(ctx, other.owner, "GET", team.workspaceId, "/properties");
    expect(stranger.statusCode).toBe(404);
    expect(stranger.json()).toMatchObject({ code: "not_found" });
  });

  it("opens the marked routes only, and logs every other one as support_denied", async () => {
    const staff = await supportStaff(ctx, db);
    await enter(ctx, db, staff, team.workspaceId);
    const id = await openAccessId(db, staff.userId);
    const houses = await wsApi(ctx, staff, "GET", team.workspaceId, "/properties");
    expect(houses.statusCode, houses.body).toBe(200);
    expect(houses.body).toContain(`Casa Ceiba ${tag}`);
    for (const path of ["/calendar", "/members", `/properties/${houseId}/stays`]) {
      const response = await wsApi(ctx, staff, "GET", team.workspaceId, path);
      expect(response.statusCode, path).toBe(404);
      expect(response.json()).toMatchObject({ code: "not_found" });
    }
    const denied = (await eventsOf("access.support_denied", team.workspaceId)).filter(
      (event) => event.metadata.supportAccessId === id,
    );
    expect(denied).toHaveLength(3);
    // Another workspace stays closed while this one is open.
    const elsewhere = await wsApi(ctx, staff, "GET", other.workspaceId, "/properties");
    expect(elsewhere.statusCode).toBe(404);
  });

  it("reads only its own tables in the database, never stays or the team", async () => {
    const staff = await supportStaff(ctx, db);
    await enter(ctx, db, staff, team.workspaceId);
    const houses = await asSupport(
      pool,
      staff.userId,
      team.workspaceId,
      `SELECT id FROM property WHERE workspace_id = $1`,
      [team.workspaceId],
    );
    expect(houses).toMatchObject({ rowCount: 1 });
    // The staff member's own memberships stay theirs; this account's rows are out of reach.
    for (const table of ["stay", "membership", "invitation", "plan_card", "stay_link"]) {
      const result = await asSupport(
        pool,
        staff.userId,
        team.workspaceId,
        `SELECT * FROM ${table} WHERE workspace_id = $1`,
        [team.workspaceId],
      );
      // Closed either by RLS (no row) or by the grants (refused).
      expect("code" in result ? result.code : result.rowCount, table).toSatisfy(
        (outcome: unknown) => outcome === "42501" || outcome === 0,
      );
    }
    const otherHouses = await asSupport(
      pool,
      staff.userId,
      team.workspaceId,
      `SELECT id FROM property WHERE workspace_id = $1`,
      [other.workspaceId],
    );
    expect(otherHouses).toMatchObject({ rowCount: 0 });
  });

  it("sees, in every other table under RLS, only what the same staff member sees without it", async () => {
    // The spec's tables (FR-C12); support_access itself is the owner connection's only.
    const allowed = new Set([
      "ai_help_usage",
      "calendar_feed",
      "extra",
      "guide",
      "guide_document",
      "guide_item",
      "guide_item_text",
      "guide_section",
      "guide_shared_link",
      "guide_topic_mark",
      "guide_version",
      "listing_content",
      "media_object",
      "property",
      "property_extras_contact",
      "restricted_value",
      "shared_block",
      "upload",
      "workspace",
      "workspace_contact",
      "workspace_data_key",
    ]);
    // No policy outside those tables names support.
    const { rows: named } = await db.query<{ table: string; policy: string }>(
      `SELECT tablename AS table, policyname AS policy FROM pg_policies
        WHERE schemaname = 'public'
          AND (coalesce(qual, '') || coalesce(with_check, '')) ~ '(app_is_support|support_access)'`,
    );
    expect(named.filter((row) => !allowed.has(row.table))).toEqual([]);

    const staff = await supportStaff(ctx, db);
    await enter(ctx, db, staff, team.workspaceId);
    const { rows: tables } = await db.query<{ table: string; scope: string | null }>(
      `SELECT c.relname AS table,
              CASE WHEN EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid
                                  AND a.attname = 'workspace_id' AND NOT a.attisdropped)
                     THEN 'workspace_id'
                   WHEN EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid
                                  AND a.attname = 'property_id' AND NOT a.attisdropped)
                     THEN 'property_id' END AS scope
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
        ORDER BY c.relname`,
    );
    expect(tables.length).toBeGreaterThan(80);
    const checked = tables.filter((row) => !allowed.has(row.table) && row.scope !== null);
    expect(checked.map((row) => row.table)).toEqual(
      expect.arrayContaining(["stay", "membership", "conversation", "chat_message", "stay_link"]),
    );
    const visible = async (table: string, scope: string, support: boolean) => {
      const filter =
        scope === "workspace_id"
          ? `workspace_id = $1`
          : `property_id IN (SELECT id FROM property WHERE workspace_id = $1)`;
      const result = await asSupport(
        pool,
        staff.userId,
        team.workspaceId,
        `SELECT count(*)::int AS n FROM ${table} WHERE ${filter}`,
        [team.workspaceId],
        { support },
      );
      // Refused by the grants counts as nothing seen.
      return "code" in result ? (result.code === "42501" ? 0 : result.error) : result.rows[0]!.n;
    };
    // The comparison tells the two apart: on an allowed table support sees the house, and the
    // same staff member without the access sees none.
    expect(await visible("property", "workspace_id", true)).toBe(1);
    expect(await visible("property", "workspace_id", false)).toBe(0);
    for (const { table, scope } of checked) {
      expect(await visible(table, scope!, true), table).toBe(await visible(table, scope!, false));
    }
  });

  it("refuses in the database what support may never do (FR-C13)", async () => {
    const staff = await supportStaff(ctx, db);
    await enter(ctx, db, staff, team.workspaceId);
    const run = (statement: string, values: unknown[] = []) =>
      asSupport(pool, staff.userId, team.workspaceId, statement, values);
    expect(await run(`UPDATE property SET plan = 'pro' WHERE id = $1`, [houseId])).toMatchObject({
      code: "42501",
    });
    expect(
      await run(`UPDATE property SET status = 'removed', removed_at = now() WHERE id = $1`, [
        houseId,
      ]),
    ).toMatchObject({ code: "42501" });
    // No delete grant or policy: refused, or no row is even visible to the delete.
    for (const statement of [
      `DELETE FROM property WHERE id = $1`,
      `DELETE FROM guide WHERE property_id = $1`,
    ]) {
      const result = await run(statement, [houseId]);
      expect("code" in result ? result.code : result.rowCount, statement).toSatisfy(
        (outcome: unknown) => outcome === "42501" || outcome === 0,
      );
    }
    const { rows: still } = await db.query(`SELECT 1 FROM guide WHERE property_id = $1`, [houseId]);
    const { rows: house } = await db.query(`SELECT 1 FROM property WHERE id = $1`, [houseId]);
    expect(house).toHaveLength(1);
    expect(still.length).toBeLessThanOrEqual(1);
    expect(
      await run(`UPDATE workspace SET name = 'Cambiado' WHERE id = $1`, [team.workspaceId]),
    ).toMatchObject({
      code: "42501",
    });
    expect(
      await run(
        `INSERT INTO stay (workspace_id, property_id, source, check_in_date, checkout_date, channel)
         VALUES ($1, $2, 'manual', '2031-03-01', '2031-03-02', 'Direct')`,
        [team.workspaceId, houseId],
      ),
    ).toMatchObject({ code: "42501" });
    expect(await run(`SELECT * FROM support_access`)).toMatchObject({ code: "42501" });
  });
});

describe("the access dies at once (FR-C04, FR-C06)", () => {
  async function openThenCheck(
    close: (staff: { userId: string; cookie: string; email: string }) => Promise<void>,
  ) {
    const staff = await supportStaff(ctx, db);
    await enter(ctx, db, staff, team.workspaceId);
    expect((await wsApi(ctx, staff, "GET", team.workspaceId, "/properties")).statusCode).toBe(200);
    await close(staff);
    const response = await wsApi(ctx, staff, "GET", team.workspaceId, "/properties");
    expect(response.statusCode).toBe(404);
    const rows = await asSupport(
      pool,
      staff.userId,
      team.workspaceId,
      `SELECT id FROM property WHERE workspace_id = $1`,
      [team.workspaceId],
    );
    expect(rows).toMatchObject({ rowCount: 0 });
    return { staff, response };
  }

  it("after «Salir»", async () => {
    const { staff, response } = await openThenCheck(async (staff) => {
      const exit = await adminCall(ctx, staff.cookie, "POST", "/support-access/exit");
      expect(exit.statusCode, exit.body).toBe(204);
    });
    expect(response.json()).toMatchObject({ code: "support_access_closed" });
    const { rows } = await db.query<{ end_reason: string }>(
      `SELECT end_reason FROM support_access WHERE staff_user_id = $1`,
      [staff.userId],
    );
    expect(rows).toEqual([{ end_reason: "exit" }]);
    const me = await api(ctx, "GET", "/api/v1/me", staff.cookie);
    expect(me.json<MeResponse>().support).toBeNull();
  });

  it("after its 60 minutes, without any write", async () => {
    await openThenCheck(async (staff) => {
      await db.query(
        `UPDATE support_access SET opened_at = now() - interval '61 minutes',
                expires_at = now() - interval '1 minute'
          WHERE staff_user_id = $1 AND ended_at IS NULL`,
        [staff.userId],
      );
    });
  });

  it("when the staff role is removed, in the same transaction", async () => {
    const { staff, response } = await openThenCheck(async (staff) => {
      await db.query(`UPDATE "user" SET is_staff = false WHERE id = $1`, [staff.userId]);
    });
    expect(response.json()).toMatchObject({ code: "not_found" });
    const { rows } = await db.query<{ end_reason: string }>(
      `SELECT end_reason FROM support_access WHERE staff_user_id = $1`,
      [staff.userId],
    );
    expect(rows).toEqual([{ end_reason: "staff_removed" }]);
  });

  it("when the account goes pending deletion", async () => {
    const closing = await seedTeam(ctx, db, `${tag}-d`);
    const staff = await supportStaff(ctx, db);
    await enter(ctx, db, staff, closing.workspaceId);
    await db.query(`UPDATE workspace SET status = 'pending_deletion' WHERE id = $1`, [
      closing.workspaceId,
    ]);
    const response = await wsApi(ctx, staff, "GET", closing.workspaceId, "/properties");
    expect(response.statusCode).toBe(404);
    const rows = await asSupport(
      pool,
      staff.userId,
      closing.workspaceId,
      `SELECT id FROM workspace WHERE id = $1`,
      [closing.workspaceId],
    );
    expect(rows).toMatchObject({ rowCount: 0 });
  });
});
