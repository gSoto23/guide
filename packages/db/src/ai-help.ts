import { sql } from "drizzle-orm";
import { monthBounds } from "@guidesk/domain";
import type { Transaction } from "./rls.js";

export type AiHelpConsumption =
  { ok: true; used: number; cap: number } | { ok: false; cap: number; renewsAt: Date };

/**
 * Takes one AI-help action from a property's monthly cap (spec 027 FR-037, research R13). One
 * statement reads the network's cap and counts the action only while the month's count is below
 * it, so concurrent requests never pass the cap. The month is the UTC calendar month the reply
 * caps use; a refusal says when the next one starts. Runs in the request's RLS transaction: the
 * row belongs to the caller's workspace, and every application session reads the cap.
 */
export async function consumeAiHelp(
  tx: Transaction,
  workspaceId: string,
  propertyId: string,
  now: Date = new Date(),
): Promise<AiHelpConsumption> {
  const { start, resetsAt } = monthBounds(now);
  const month = start.toISOString().slice(0, 10);
  const result = await tx.execute<{ cap: number; used: number | null }>(sql`
    WITH setting AS (
      SELECT ai_help_monthly_cap AS cap FROM network_setting WHERE id = 1
    ), counted AS (
      INSERT INTO ai_help_usage (workspace_id, property_id, month, used)
      SELECT ${workspaceId}::uuid, ${propertyId}::uuid, ${month}::date, 1 FROM setting
      ON CONFLICT (property_id, month) DO UPDATE SET used = ai_help_usage.used + 1
       WHERE ai_help_usage.used < (SELECT cap FROM setting)
      RETURNING used
    )
    SELECT setting.cap, counted.used FROM setting LEFT JOIN counted ON true`);
  const row = result.rows[0];
  if (!row) throw new Error("network_setting has no row 1");
  const cap = Number(row.cap);
  if (row.used === null) return { ok: false, cap, renewsAt: resetsAt };
  return { ok: true, used: Number(row.used), cap };
}
