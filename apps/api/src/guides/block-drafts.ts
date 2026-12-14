import { eq } from "drizzle-orm";
import { sharedBlock, type Transaction } from "@guidesk/db";
import type { SharedBlockSnapshot } from "@guidesk/domain";

/** Publishes a block's draft: its snapshot and revision go live; guides follow by the fan-out. */
export async function publishBlockDraft(
  tx: Transaction,
  block: { id: string; revision: number },
  items: SharedBlockSnapshot["items"],
  userId: string,
  now: Date,
): Promise<void> {
  await tx
    .update(sharedBlock)
    .set({
      status: "published",
      hasUnpublishedChanges: false,
      publishedRevision: block.revision,
      publishedSnapshot: { items },
      publishedAt: now,
      publishedBy: userId,
    })
    .where(eq(sharedBlock.id, block.id));
}
