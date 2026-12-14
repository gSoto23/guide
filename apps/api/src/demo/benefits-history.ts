import { sql } from "drizzle-orm";
import type { Database } from "@guidesk/db";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Draws again when a drawn code is taken; a clash is about one in 10¹¹ per code. */
const DRAW_ATTEMPTS = 5;

/**
 * Spec 031b T015 (FR-007, research R7): a Benefits code for every stay of the demo workspace.
 * The database makes the codes of current and upcoming stays when they are inserted; past stays
 * get theirs here, drawn with the same prefix (the demo zone's `DEM`). A past stay's code reads as
 * expired, since a code's validity comes from its stay.
 */
export async function seedStayCodes(tx: Tx, workspaceId: string): Promise<void> {
  for (let attempt = 0; attempt < DRAW_ATTEMPTS; attempt += 1) {
    await tx.execute(sql`
      INSERT INTO benefit_code (workspace_id, stay_id, zone_id, code)
      SELECT s.workspace_id, s.id, p.zone_id,
             benefit_code_draw(coalesce(z.code_prefix, upper(p.country)))
      FROM stay s
      JOIN property p ON p.id = s.property_id
      LEFT JOIN zone z ON z.id = p.zone_id
      WHERE s.workspace_id = ${workspaceId}
        AND s.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM benefit_code c WHERE c.stay_id = s.id)
      ON CONFLICT DO NOTHING`);
    const { rows } = await tx.execute<{ missing: number }>(sql`
      SELECT count(*)::int AS missing FROM stay s
      WHERE s.workspace_id = ${workspaceId} AND s.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM benefit_code c WHERE c.stay_id = s.id)`);
    if (Number(rows[0]?.missing ?? 0) === 0) return;
  }
  throw new Error("Could not draw a Benefits code for every demo stay.");
}
