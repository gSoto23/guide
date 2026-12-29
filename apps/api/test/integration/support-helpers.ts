import pg from "pg";
import type { SupportAccessView } from "@guidesk/contracts";
import { adminCall, staffAccount } from "./admin-helpers.js";
import type { systemQuery } from "./helpers.js";
import type { createTestApp } from "./test-app.js";

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
type SystemDb = ReturnType<typeof systemQuery>;

/** A signed-in staff member with a passkey confirmed a moment ago (fictional). */
export async function supportStaff(ctx: TestApp, db: SystemDb) {
  const staff = await staffAccount(ctx, db, { passkey: true });
  await freshPasskey(db, staff.email, "1 minute");
  return staff;
}

/**
 * The staff member's last confirmation becomes a passkey `age` ago. A passkey sign-in also
 * meets the second factor, as it does for real staff sessions.
 */
async function freshPasskey(db: SystemDb, email: string, age = "2 seconds"): Promise<void> {
  await db.query(
    `UPDATE session_assurance SET method = 'passkey', mfa_satisfied = true,
            strong_auth_at = now() - $1::interval
      WHERE user_id = (SELECT id FROM "user" WHERE email = $2)`,
    [age, email],
  );
}

/**
 * Enters an account as support (spec 046 FR-C02). The passkey confirmation is moved to a few
 * seconds ago first, since each entry uses one up.
 */
export async function enter(
  ctx: TestApp,
  db: SystemDb,
  staff: { email: string; cookie: string },
  workspaceId: string,
  reason = "El dueño pidió ayuda con la guía",
): Promise<SupportAccessView> {
  await freshPasskey(db, staff.email);
  const response = await adminCall(
    ctx,
    staff.cookie,
    "POST",
    `/accounts/${workspaceId}/support-access`,
    {
      reason,
    },
  );
  if (response.statusCode !== 201) {
    throw new Error(`support entry failed: ${response.statusCode} ${response.body}`);
  }
  return response.json<SupportAccessView>();
}

/** The staff member's open access id, read on the owner connection. */
export async function openAccessId(db: SystemDb, staffUserId: string): Promise<string | null> {
  const { rows } = await db.query<{ id: string }>(
    `SELECT id FROM support_access WHERE staff_user_id = $1 AND ended_at IS NULL`,
    [staffUserId],
  );
  return rows[0]?.id ?? null;
}

/**
 * Runs `statement` as the application role in a support request's context: the user, the
 * workspace, no role, and the access the database computes itself (as `withRlsContext` does).
 * Returns the rows, or the error's code and message.
 */
export async function asSupport(
  pool: pg.Pool,
  userId: string,
  workspaceId: string,
  statement: string,
  values: unknown[] = [],
  /** `support: false` runs the same request with no support access, for comparison. */
  options: { support?: boolean } = {},
): Promise<
  { rows: Record<string, unknown>[]; rowCount: number } | { error: string; code: string }
> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE guidesk_app");
    await client.query(
      `SELECT set_config('app.user_id', $1, true), set_config('app.workspace_id', $2, true),
              set_config('app.workspace_role', COALESCE(app_membership_role($2::uuid, $1), ''), true)`,
      [userId, workspaceId],
    );
    if (options.support !== false) {
      await client.query(
        `SELECT set_config('app.support_access_id',
           CASE WHEN app_current_workspace_role() IS NULL
                THEN COALESCE(app_support_access_id($1::uuid, $2)::text, '') ELSE '' END, true)`,
        [workspaceId, userId],
      );
    }
    const result = await client.query(statement, values);
    await client.query("ROLLBACK");
    return { rows: result.rows as Record<string, unknown>[], rowCount: result.rowCount ?? 0 };
  } catch (error) {
    await client.query("ROLLBACK");
    const failure = error as { message?: string; code?: string };
    return { error: failure.message ?? String(error), code: failure.code ?? "" };
  } finally {
    client.release();
  }
}

/** The admin records of one access's writes. */
export async function supportChanges(db: SystemDb, accessId: string) {
  const { rows } = await db.query<{
    target_kind: string;
    target_id: string;
    before: unknown;
    after: unknown;
  }>(
    `SELECT target_kind, target_id, before, after FROM admin_action
      WHERE action = 'support.changed' AND after ->> 'supportAccessId' = $1
      ORDER BY created_at, id`,
    [accessId],
  );
  return rows;
}
