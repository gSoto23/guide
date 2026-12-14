import { createHash } from "node:crypto";
import {
  buildSnapshot,
  canonicalJson,
  type DraftSection,
  type GuideSnapshot,
  type SegDocument,
} from "@guidesk/domain";
import type { GuideContext } from "./guide-view.service.js";

/**
 * The draft as a publish would store it, and its hash (spec 032c R8). Publish's "same content"
 * check and «Cambios sin publicar» use these, so both agree on what changed.
 *
 * Snapshots keep order and no position numbers, so moving a block away and back gives the same
 * snapshot, and `canonicalJson` sorts keys, so a stored (jsonb) copy hashes the same as a fresh one.
 */

/** The draft in the domain's shape. */
export function draftSections(ctx: GuideContext): DraftSection[] {
  return ctx.sections.map((section) => ({
    id: section.id,
    kind: section.kind,
    title: section.title,
    position: section.position,
    hidden: section.hidden,
    coverMediaId: section.coverMediaId,
    items: ctx.items
      .filter((item) => item.sectionId === section.id)
      .map((item) => ({
        id: item.id,
        kind: item.kind,
        position: item.position,
        source: item.source,
        sourceDetail: item.sourceDetail,
        reviewed: item.reviewedAt !== null,
        sourceLanguage: item.sourceLanguage,
        topics: item.topics,
        factKey: item.factKey,
        mediaId: item.mediaId,
        recommendation: item.recommendation,
        texts: Object.fromEntries(
          ctx.texts
            .filter((text) => text.itemId === item.id)
            .map((text) => [
              text.language,
              { doc: text.doc as SegDocument | null, origin: text.origin, state: text.state },
            ]),
        ),
      })),
  }));
}

/** The snapshot a publish would store now. */
export function draftSnapshot(ctx: GuideContext): GuideSnapshot {
  return buildSnapshot({
    languages: ctx.property.guideLanguages,
    sections: draftSections(ctx),
    sharedBlocks: ctx.sharedBlocks,
    links: ctx.links,
  });
}

/** A hash of a snapshot (or a shared block's items) with sorted keys. */
export function hashOf(snapshot: unknown): string {
  return createHash("sha256").update(canonicalJson(snapshot)).digest("hex");
}
