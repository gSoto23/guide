import { eq } from "drizzle-orm";
import { guideItem, guideItemText, sharedBlock, type Transaction } from "@guidesk/db";
import {
  snapshotItem,
  type DraftItem,
  type SegDocument,
  type SharedBlockSnapshot,
} from "@guidesk/domain";

type ItemRow = typeof guideItem.$inferSelect;
type TextRow = typeof guideItemText.$inferSelect;
type Language = "es" | "en";

/** Shared blocks are written in, and published to, both guide languages (research R14). */
export const BLOCK_LANGUAGES: readonly Language[] = ["es", "en"];

/**
 * A block's reviewed draft items as a snapshot stores them (research R14). Spec 032b R4: a guide's
 * draft shows its shared blocks' drafts, and publishing stores exactly these items, so the draft a
 * host checks is the one that goes live.
 */
export function blockSnapshotItems(
  items: readonly ItemRow[],
  texts: readonly TextRow[],
): SharedBlockSnapshot["items"] {
  return items
    .filter((item) => item.reviewedAt !== null)
    .map((item) => {
      const draft: DraftItem = {
        id: item.id,
        kind: item.kind,
        position: item.position,
        source: item.source,
        reviewed: true,
        sourceLanguage: item.sourceLanguage,
        topics: item.topics,
        mediaId: item.mediaId,
        recommendation: item.recommendation,
        texts: Object.fromEntries(
          texts
            .filter((text) => text.itemId === item.id)
            .map((text) => [
              text.language,
              { doc: text.doc as SegDocument | null, origin: text.origin, state: text.state },
            ]),
        ),
      };
      return snapshotItem(draft, BLOCK_LANGUAGES);
    });
}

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
