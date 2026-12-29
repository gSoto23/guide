import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { Database } from "../client.js";
import { user } from "../schema/auth.js";
import { supportAccess } from "../schema/admin.js";
import { workspace } from "../schema/tenancy.js";
import type { Transaction } from "../rls.js";

export interface OpenSupportAccess {
  id: string;
  workspaceId: string;
  workspaceName: string;
  expiresAt: Date;
}

/**
 * The staff member's open support access (spec 046 FR-C05): not ended, not expired, still staff,
 * the workspace active. Owner connection only: the request role has no grant on support_access.
 */
export async function openSupportAccessOf(
  db: Database | Transaction,
  userId: string,
): Promise<OpenSupportAccess | null> {
  const [row] = await db
    .select({
      id: supportAccess.id,
      workspaceId: supportAccess.workspaceId,
      workspaceName: workspace.name,
      expiresAt: supportAccess.expiresAt,
    })
    .from(supportAccess)
    .innerJoin(user, eq(user.id, supportAccess.staffUserId))
    .innerJoin(workspace, eq(workspace.id, supportAccess.workspaceId))
    .where(
      and(
        eq(supportAccess.staffUserId, userId),
        isNull(supportAccess.endedAt),
        gt(supportAccess.expiresAt, sql`now()`),
        eq(user.isStaff, true),
        eq(workspace.status, "active"),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * Ends an access with its admin record and the owner's security event, through
 * `support_access_close()` (migration 0075). False when it had already ended.
 */
export async function closeSupportAccess(
  db: Database | Transaction,
  accessId: string,
  reason: "exit" | "replaced" | "staff_removed" | "expired",
): Promise<boolean> {
  const result = await db.execute<{ closed: boolean }>(
    sql`SELECT support_access_close(${accessId}::uuid, ${reason}) AS closed`,
  );
  return result.rows[0]?.closed === true;
}
