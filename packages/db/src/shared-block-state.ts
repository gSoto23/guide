import { asc, eq, inArray } from "drizzle-orm";
import {
  canonicalJson,
  snapshotItem,
  type DraftItem,
  type SegDocument,
  type SharedBlockSnapshot,
} from "@guidesk/domain";
import type { Database } from "./client.js";
import type { Transaction } from "./rls.js";
import { guideItem, guideItemText, sharedBlock } from "./schema/guides.js";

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

/**
 * Spec 032c R8: whether a published block's draft items differ from its published snapshot, so
 * an edit undone by hand clears «cambios sin publicar».
 */
export function publishedBlockDiffers(
  items: SharedBlockSnapshot["items"],
  publishedSnapshot: unknown,
): boolean {
  const published = (publishedSnapshot as { items?: unknown } | null)?.items ?? null;
  return canonicalJson(items) !== canonicalJson(published);
}

/**
 * Brings a published block's «cambios sin publicar» up to date from its draft. A translation that
 * lands after a publish changes the draft with no write through the API (032c staging Day 2).
 */
export async function refreshSharedBlockFlag(
  db: Database | Transaction,
  blockId: string,
): Promise<void> {
  const [block] = await db
    .select({
      status: sharedBlock.status,
      flag: sharedBlock.hasUnpublishedChanges,
      publishedSnapshot: sharedBlock.publishedSnapshot,
    })
    .from(sharedBlock)
    .where(eq(sharedBlock.id, blockId))
    .limit(1);
  if (block?.status !== "published") return;
  const items = await db
    .select()
    .from(guideItem)
    .where(eq(guideItem.sharedBlockId, blockId))
    .orderBy(asc(guideItem.position));
  const texts = items.length
    ? await db
        .select()
        .from(guideItemText)
        .where(
          inArray(
            guideItemText.itemId,
            items.map((item) => item.id),
          ),
        )
    : [];
  const differs = publishedBlockDiffers(blockSnapshotItems(items, texts), block.publishedSnapshot);
  if (differs !== block.flag) {
    await db
      .update(sharedBlock)
      .set({ hasUnpublishedChanges: differs })
      .where(eq(sharedBlock.id, blockId));
  }
}
