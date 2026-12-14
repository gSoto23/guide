import { sql } from "drizzle-orm";
import type { Transaction } from "@guidesk/db";

/**
 * Serializes the 50-block check per account: two shares or creates at once can't both pass it at
 * 49 (032b audit). Held until the request's transaction ends. Its own file, so the guides and
 * shared-blocks services can both use it without importing each other.
 */
export async function lockSharedBlockCount(tx: Transaction, workspaceId: string): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`shared_block.count:${workspaceId}`}))`,
  );
}
