import { sql } from "drizzle-orm";
import { isPaidPlan, type PaidPlan } from "@guidesk/domain";
import type { Database } from "./client.js";
import type { Transaction } from "./rls.js";

export interface PropertySlots {
  workspaceStatus: "active" | "pending_deletion";
  /** Active Free houses (spec 034a FR-002: at most 2). */
  freeActive: number;
  /** The plan of houses added after the Free ones; null when none can be added (FR-003). */
  extraPlan: PaidPlan | null;
}

/**
 * Locks the workspace row until the transaction ends, then counts its active Free houses
 * (spec 034a research R3; spec 003 research R12). Every creation and restore path calls this
 * before writing, so parallel creations and imports cannot take the same Free place; the
 * `property_free_limit` trigger checks again at commit. Works in the request context (owners and
 * admins, who may lock the row) and in the system context. Null when the row is not visible.
 */
export async function lockPropertySlots(
  tx: Database | Transaction,
  workspaceId: string,
): Promise<PropertySlots | null> {
  const locked = await tx.execute<{ status: string; extra_property_plan: string | null }>(
    sql`SELECT status, extra_property_plan FROM workspace WHERE id = ${workspaceId} FOR UPDATE`,
  );
  const row = locked.rows[0];
  if (!row) return null;
  const counted = await tx.execute<{ free: number }>(
    sql`SELECT count(*)::int AS free FROM property
         WHERE workspace_id = ${workspaceId} AND status = 'active' AND plan = 'free'`,
  );
  return {
    workspaceStatus: row.status === "pending_deletion" ? "pending_deletion" : "active",
    freeActive: Number(counted.rows[0]?.free ?? 0),
    extraPlan: isPaidPlan(row.extra_property_plan) ? row.extra_property_plan : null,
  };
}

/** Active properties of a workspace, for the MFA threshold (FR-048). */
export async function countActiveProperties(
  db: Database | Transaction,
  workspaceId: string,
): Promise<number> {
  const result = await db.execute<{ count: number }>(
    sql`SELECT count(*)::int AS count FROM property WHERE workspace_id = ${workspaceId} AND status = 'active'`,
  );
  return Number(result.rows[0]?.count ?? 0);
}
