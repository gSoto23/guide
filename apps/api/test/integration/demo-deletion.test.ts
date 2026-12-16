import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { AccountList, DemoAccountResult, WorkspaceDeletionResponse } from "@guidesk/contracts";
import { adminCall, staffAccount } from "./admin-helpers.js";
import { signIn, systemQuery, uniqueEmail } from "./helpers.js";
import { api, newOwner } from "./invitation-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * «Eliminar demo» (spec 037 US4, FR-010 to FR-012): staff delete a partner's demo workspace. The
 * API and, on its own, the database function refuse hosts, real workspaces and deleted ones; the
 * logs name the staff member; a new demo can be made; and the owner restores the old one only while
 * they have no other active demo. Fictional accounts.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let pool: pg.Pool;
let staff: { cookie: string; userId: string };

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  pool = new pg.Pool({ connectionString: inject("databaseUrl"), max: 1 });
  staff = await staffAccount(ctx, db, { passkey: true });
});

afterAll(async () => {
  await pool.end();
  await db.close();
  await ctx.app.close();
});

const remove = (workspaceId: string, cookie = staff.cookie) =>
  adminCall(ctx, cookie, "DELETE", `/accounts/${workspaceId}/demo`);

const create = (email: string) => adminCall(ctx, staff.cookie, "POST", "/accounts/demo", { email });

async function newDemo(email: string): Promise<DemoAccountResult> {
  const response = await create(email);
  expect(response.statusCode, response.body).toBe(201);
  return response.json<DemoAccountResult>();
}

async function workspaceRow(id: string) {
  const { rows } = await db.query<{ status: string; days: number | null }>(
    `SELECT status, round(extract(epoch FROM purge_after - now()) / 86400)::int AS days
       FROM workspace WHERE id = $1`,
    [id],
  );
  return rows[0]!;
}

async function userIdOf(email: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(`SELECT id FROM "user" WHERE email = $1`, [
    email,
  ]);
  return rows[0]!.id;
}

async function activeDemos(email: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM workspace w JOIN membership m ON m.workspace_id = w.id
      WHERE w.demo AND w.status = 'active' AND m.role = 'owner' AND m.user_id = $1`,
    [await userIdOf(email)],
  );
  return rows[0]!.n;
}

/** Calls the function as the application role with `userId` signed in; returns its SQLSTATE. */
async function callAs(userId: string | null, workspaceId: string): Promise<string> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE guidesk_app");
    if (userId) await client.query(`SELECT set_config('app.user_id', $1, true)`, [userId]);
    await client.query(`SELECT schedule_demo_deletion($1::uuid)`, [workspaceId]);
    return "ok";
  } catch (error) {
    return (error as { code?: string }).code ?? "unknown";
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
}

describe("staff delete a demo workspace (spec 037 US4)", () => {
  it("deletes it for 30 days, logs the staff member and tells its members", async () => {
    const owner = await newOwner(ctx, "demo-del-owner");
    const demo = await newDemo(owner.email);
    const agentEmail = uniqueEmail("demo-del-agent");
    await signIn(ctx, agentEmail);
    await db.query(
      `INSERT INTO membership (workspace_id, user_id, role) VALUES ($1, $2, 'agent')`,
      [demo.workspaceId, await userIdOf(agentEmail)],
    );
    await db.query(
      `INSERT INTO invitation (workspace_id, email, role, token_hash, invited_by, expires_at)
       VALUES ($1, $2, 'agent', $3, $4, now() + interval '7 days')`,
      [demo.workspaceId, uniqueEmail("demo-del-invited"), uniqueEmail("hash"), staff.userId],
    );

    const response = await remove(demo.workspaceId);
    expect(response.statusCode, response.body).toBe(202);
    const result = response.json<WorkspaceDeletionResponse>();
    expect(result.status).toBe("pending_deletion");
    expect(await workspaceRow(demo.workspaceId)).toEqual({ status: "pending_deletion", days: 30 });

    // The owner didn't do it: the event is its own type, with staff as its actor.
    const events = await db.query<{ type: string; actor_user_id: string }>(
      `SELECT type, actor_user_id FROM security_event
        WHERE workspace_id = $1 AND type LIKE 'workspace.%deletion_scheduled'`,
      [demo.workspaceId],
    );
    expect(events.rows).toEqual([
      { type: "workspace.demo_deletion_scheduled", actor_user_id: staff.userId },
    ]);
    const records = await db.query(
      `SELECT staff_user_id, target_kind, before, after FROM admin_action
        WHERE action = 'account.demo_deleted' AND target_id = $1`,
      [demo.workspaceId],
    );
    expect(records.rows).toEqual([
      {
        staff_user_id: staff.userId,
        target_kind: "workspace",
        before: { status: "active" },
        after: { status: "pending_deletion", purgeAfter: result.purgeAfter },
      },
    ]);

    const notices = await db.query<{ to: string; text: string }>(
      `SELECT data->>'to' AS to, data->>'text' AS text FROM pgboss.job
        WHERE data->>'template' = 'workspace.deletion_scheduled' AND data->>'to' IN ($1, $2)`,
      [owner.email, agentEmail],
    );
    expect(notices.rows.map((row) => row.to).sort()).toEqual([owner.email, agentEmail].sort());
    for (const notice of notices.rows) {
      expect(notice.text).toContain("Guidesk");
      expect(notice.text).not.toMatch(/El dueño eliminó|The owner deleted/);
    }
    const invitations = await db.query<{ status: string }>(
      `SELECT status FROM invitation WHERE workspace_id = $1`,
      [demo.workspaceId],
    );
    expect(invitations.rows).toEqual([{ status: "revoked" }]);

    // It leaves «Cuentas», and a second press changes nothing.
    const list = await adminCall(
      ctx,
      staff.cookie,
      "GET",
      `/accounts?includeDemo=true&q=${encodeURIComponent(owner.email)}`,
    );
    expect(list.json<AccountList>().items.map((item) => item.workspaceId)).toEqual([
      owner.workspaceId,
    ]);
    const again = await remove(demo.workspaceId);
    expect(again.statusCode, again.body).toBe(409);
    expect(again.json()).toMatchObject({ code: "demo_not_active" });
  }, 120_000);

  it("then lets staff make a new one, and the owner restore only one at a time", async () => {
    const owner = await newOwner(ctx, "demo-del-again");
    const first = await newDemo(owner.email);
    expect((await create(owner.email)).json()).toMatchObject({ code: "demo_exists" });
    expect((await remove(first.workspaceId)).statusCode).toBe(202);

    const restore = (workspaceId: string) =>
      api(ctx, "POST", `/api/v1/workspaces/${workspaceId}/restore`, owner.cookie);
    // Without another demo the owner gets it back, and the log says the owner did that.
    expect((await restore(first.workspaceId)).statusCode).toBe(200);
    expect(await workspaceRow(first.workspaceId)).toEqual({ status: "active", days: null });

    expect((await remove(first.workspaceId)).statusCode).toBe(202);
    const second = await newDemo(owner.email);
    expect(second.workspaceName).toBe("Demo · Guidesk 2");
    const refused = await restore(first.workspaceId);
    expect(refused.statusCode, refused.body).toBe(409);
    expect(refused.json()).toMatchObject({ code: "demo_exists" });
    expect(await workspaceRow(first.workspaceId)).toMatchObject({ status: "pending_deletion" });
    expect(await activeDemos(owner.email)).toBe(1);

    // Once the newer one goes, the older one can come back.
    expect((await remove(second.workspaceId)).statusCode).toBe(202);
    expect((await restore(first.workspaceId)).statusCode).toBe(200);
    expect(await activeDemos(owner.email)).toBe(1);

    // A restore and a new demo at the same moment leave one active demo.
    expect((await remove(first.workspaceId)).statusCode).toBe(202);
    const race = await Promise.all([restore(first.workspaceId), create(owner.email)]);
    expect(race.filter((response) => response.statusCode < 300)).toHaveLength(1);
    expect(race.find((response) => response.statusCode >= 300)!.json()).toMatchObject({
      code: "demo_exists",
    });
    expect(await activeDemos(owner.email)).toBe(1);
  }, 240_000);

  it("still restores a real workspace while its owner has an active demo", async () => {
    const owner = await newOwner(ctx, "demo-del-real");
    await newDemo(owner.email);
    await db.query(
      `UPDATE workspace SET status = 'pending_deletion', deleted_at = now(),
              purge_after = now() + interval '30 days' WHERE id = $1`,
      [owner.workspaceId],
    );
    const restored = await api(
      ctx,
      "POST",
      `/api/v1/workspaces/${owner.workspaceId}/restore`,
      owner.cookie,
    );
    expect(restored.statusCode, restored.body).toBe(200);
  }, 120_000);
});

describe("what staff can't delete (spec 037 FR-011)", () => {
  it("refuses a real workspace in the API and in the database, and changes nothing", async () => {
    const owner = await newOwner(ctx, "demo-del-host");
    const refused = await remove(owner.workspaceId);
    expect(refused.statusCode, refused.body).toBe(409);
    expect(refused.json()).toMatchObject({ code: "not_a_demo" });
    expect(await callAs(staff.userId, owner.workspaceId)).toBe("GD422");
    expect(await workspaceRow(owner.workspaceId)).toEqual({ status: "active", days: null });
    const traces = await db.query(
      `SELECT 1 FROM admin_action WHERE action = 'account.demo_deleted' AND target_id = $1
       UNION ALL
       SELECT 1 FROM security_event
        WHERE type = 'workspace.demo_deletion_scheduled' AND workspace_id = $1::uuid`,
      [owner.workspaceId],
    );
    expect(traces.rowCount).toBe(0);
  });

  it("refuses everyone but staff, in the API and in the database", async () => {
    const owner = await newOwner(ctx, "demo-del-nonstaff");
    await db.query(`UPDATE workspace SET demo = true WHERE id = $1`, [owner.workspaceId]);
    const byOwner = await remove(owner.workspaceId, owner.cookie);
    expect(byOwner.statusCode).toBe(404);
    expect(await callAs(await userIdOf(owner.email), owner.workspaceId)).toBe("GD403");
    expect(await callAs(null, owner.workspaceId)).toBe("GD403");
    expect(await workspaceRow(owner.workspaceId)).toEqual({ status: "active", days: null });
    // The same call by staff passes, so the refusals above are about who asked.
    expect(await callAs(staff.userId, owner.workspaceId)).toBe("ok");
  });

  it("refuses a deleted demo in the database, and an unknown workspace", async () => {
    const owner = await newOwner(ctx, "demo-del-gone");
    await db.query(
      `UPDATE workspace SET demo = true, status = 'pending_deletion', deleted_at = now(),
              purge_after = now() + interval '3 days' WHERE id = $1`,
      [owner.workspaceId],
    );
    expect(await callAs(staff.userId, owner.workspaceId)).toBe("GD409");
    expect(await workspaceRow(owner.workspaceId)).toEqual({ status: "pending_deletion", days: 3 });
    const unknown = "00000000-0000-4000-8000-000000000037";
    expect(await callAs(staff.userId, unknown)).toBe("GD404");
    expect((await remove(unknown)).statusCode).toBe(404);
  });
});
