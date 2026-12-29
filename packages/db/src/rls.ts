import { sql } from "drizzle-orm";
import type { Database } from "./client.js";

/** The role every request transaction runs as (migration 0000_roles.sql). */
export const APP_ROLE = "guidesk_app";

export interface RlsContext {
  /** The signed-in user (Better Auth user ID). */
  userId: string;
  /** Set on workspace-scoped routes. */
  workspaceId?: string | undefined;
  /** Set on provider routes (spec 029): the business whose access the caller uses. */
  businessId?: string | undefined;
  /**
   * Spec 046 FR-C12: the workspace guard admitted the caller as Guidesk support. The database still
   * decides: the setting comes from `app_support_access_id()`, only when the caller has no
   * membership role there.
   */
  support?: boolean | undefined;
}

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The caller's access at the route's business, as computed inside withRlsContext (spec 029). */
export async function currentBusinessAccess(
  tx: Transaction,
): Promise<{ businessId: string; accessId: string; role: "owner" | "cashier" } | null> {
  const result = await tx.execute<{
    business_id: string | null;
    access_id: string | null;
    role: string | null;
  }>(
    sql`SELECT app_current_business_id()::text AS business_id,
      app_current_business_access_id()::text AS access_id, app_business_role() AS role`,
  );
  const row = result.rows[0];
  if (!row?.business_id || !row.access_id) return null;
  return row.role === "owner" || row.role === "cashier"
    ? { businessId: row.business_id, accessId: row.access_id, role: row.role }
    : null;
}

/** The support access the request runs in (spec 046), as computed inside withRlsContext. */
export async function currentSupportAccessId(tx: Transaction): Promise<string | null> {
  const result = await tx.execute<{ id: string | null }>(
    sql`SELECT CASE WHEN app_is_support() THEN app_current_support_access_id()::text END AS id`,
  );
  return result.rows[0]?.id ?? null;
}

/** Workspace role of the current user, as computed inside withRlsContext. */
export async function currentWorkspaceRole(
  tx: Transaction,
): Promise<"owner" | "admin" | "agent" | null> {
  const result = await tx.execute<{ role: string | null }>(
    sql`SELECT app_current_workspace_role() AS role`,
  );
  const role = result.rows[0]?.role ?? null;
  return role === "owner" || role === "admin" || role === "agent" ? role : null;
}

/**
 * Runs `fn` in a transaction that switches to guidesk_app and sets the request context used by
 * RLS policies (research R4, T014). On workspace routes it also sets the caller's role there. Settings are transaction-scoped (`SET LOCAL` semantics), so a
 * pooled connection never carries one request's context into the next.
 */
export async function withRlsContext<T>(
  db: Database,
  context: RlsContext,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  if (!context.userId) {
    throw new Error("withRlsContext requires a userId");
  }
  if (context.workspaceId !== undefined && !UUID_PATTERN.test(context.workspaceId)) {
    throw new Error("withRlsContext requires workspaceId to be a UUID");
  }
  if (context.businessId !== undefined && !UUID_PATTERN.test(context.businessId)) {
    throw new Error("withRlsContext requires businessId to be a UUID");
  }
  return db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL ROLE ${APP_ROLE}`));
    await tx.execute(
      sql`SELECT set_config('app.user_id', ${context.userId}, true), set_config('app.workspace_id', ${context.workspaceId ?? ""}, true)`,
    );
    if (context.workspaceId !== undefined) {
      // The role comes from the caller's own membership row, so policies never trust a role
      // supplied by the application. Non-owners get none while the workspace is pending deletion
      // (migration 0015, T103).
      await tx.execute(
        sql`SELECT set_config('app.workspace_role', COALESCE(app_membership_role(${context.workspaceId}::uuid, ${context.userId}), ''), true)`,
      );
      if (context.support) {
        // Never a role (FR-C12): support gets its own policies, and app_is_support() reads the
        // access row again on every check.
        await tx.execute(
          sql`SELECT set_config('app.support_access_id', CASE WHEN app_current_workspace_role() IS NULL THEN COALESCE(app_support_access_id(${context.workspaceId}::uuid, ${context.userId})::text, '') ELSE '' END, true)`,
        );
      }
    }
    if (context.businessId !== undefined) {
      // The access comes from the caller's verified email matching a not-removed access row, so
      // policies never trust a business or role supplied by the application (migration 0052).
      await tx.execute(
        sql`SELECT set_config('app.business_id', ${context.businessId}, true),
          set_config('app.business_access_id', COALESCE(a.access_id::text, ''), true),
          set_config('app.business_role', COALESCE(a.role, ''), true)
          FROM (SELECT NULL) AS anchor
          LEFT JOIN app_business_access(${context.businessId}::uuid) a ON true`,
      );
    }
    return fn(tx);
  });
}
