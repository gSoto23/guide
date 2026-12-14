import { Injectable } from "@nestjs/common";
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type {
  CreateBlockItemBody,
  CreateSharedBlockBody,
  SharedBlockList,
  SharedBlockProperties,
  SharedBlockPublishResult,
  SharedBlockSummary,
  SharedBlockHousesBody,
  SharedBlockView,
  UpdateBlockItemBody,
  UpdateSharedBlockBody,
} from "@guidesk/contracts";
import { documentTextLength, type GuideDocument } from "@guidesk/contracts";
import {
  guide,
  guideItem,
  guideItemText,
  guideSharedLink,
  mediaObject,
  property,
  sharedBlock,
} from "@guidesk/db";
import {
  JOB_QUEUES,
  MAX_SHARED_BLOCKS,
  TRANSLATE_DEBOUNCE_SECONDS,
  type GuideTranslateJob,
  type SharedBlockPublishJob,
} from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { BLOCK_LANGUAGES, blockSnapshotItems, publishBlockDraft } from "../guides/block-drafts.js";
import { GuideViewService, type Caller } from "../guides/guide-view.service.js";
import { GuidesService } from "../guides/guides.service.js";
import { hashOf } from "../guides/snapshot-hash.js";
import { JobQueueService } from "../jobs/job-queue.service.js";
import { SecurityLogService } from "../security-log/security-log.service.js";
import { CrossTenantService } from "../tenancy/cross-tenant.js";
import { lockSharedBlockCount } from "./block-count-lock.js";

type BlockRow = typeof sharedBlock.$inferSelect;
type Language = "es" | "en";

/**
 * Workspace shared content (feature 003 US7, research R14, FR-057 to FR-062): blocks with their own
 * items and draft, a published snapshot with a revision, and the `shared-block.publish` fan-out
 * that updates every inheriting published guide. Locked-field references are refused in blocks
 * (the contract's schema), because a block belongs to no property.
 */
@Injectable()
export class SharedBlocksService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly views: GuideViewService,
    private readonly guides: GuidesService,
    private readonly jobs: JobQueueService,
    private readonly securityLog: SecurityLogService,
    private readonly crossTenant: CrossTenantService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  private async counts(workspaceId: string) {
    const rows = await this.tx
      .select({ blockId: guideSharedLink.sharedBlockId, mode: guideSharedLink.mode })
      .from(guideSharedLink)
      .innerJoin(guide, eq(guide.id, guideSharedLink.guideId))
      .innerJoin(property, eq(property.id, guide.propertyId))
      .where(and(eq(guideSharedLink.workspaceId, workspaceId), eq(property.status, "active")));
    const [{ total } = { total: 0 }] = await this.tx
      .select({ total: sql<number>`count(*)::int` })
      .from(property)
      .where(and(eq(property.workspaceId, workspaceId), eq(property.status, "active")));
    return { rows, total };
  }

  private summaryOf(
    row: BlockRow,
    counts: { rows: { blockId: string; mode: string }[]; total: number },
  ): SharedBlockSummary {
    const own = counts.rows.filter((link) => link.blockId === row.id);
    const override = own.filter((link) => link.mode === "override").length;
    const exclude = own.filter((link) => link.mode === "exclude").length;
    return {
      id: row.id,
      name: row.name,
      sectionKind: row.sectionKind,
      position: row.position,
      status: row.status,
      revision: row.revision,
      hasUnpublishedChanges: row.hasUnpublishedChanges,
      publishedRevision: row.publishedRevision,
      counts: { inherit: Math.max(0, counts.total - override - exclude), override, exclude },
    };
  }

  async list(workspaceId: string): Promise<SharedBlockList> {
    const rows = await this.tx
      .select()
      .from(sharedBlock)
      .where(eq(sharedBlock.workspaceId, workspaceId))
      .orderBy(asc(sharedBlock.sectionKind), asc(sharedBlock.position), asc(sharedBlock.createdAt));
    const counts = await this.counts(workspaceId);
    return { items: rows.map((row) => this.summaryOf(row, counts)), limit: MAX_SHARED_BLOCKS };
  }

  async create(
    caller: Caller,
    workspaceId: string,
    body: CreateSharedBlockBody,
  ): Promise<SharedBlockView> {
    await lockSharedBlockCount(this.tx, workspaceId);
    const [{ count } = { count: 0 }] = await this.tx
      .select({ count: sql<number>`count(*)::int` })
      .from(sharedBlock)
      .where(eq(sharedBlock.workspaceId, workspaceId));
    if (count >= MAX_SHARED_BLOCKS) {
      throw new ApiProblem(422, "shared_block_limit", undefined, {
        details: { limit: MAX_SHARED_BLOCKS },
      });
    }
    const [{ position } = { position: 0 }] = await this.tx
      .select({ position: sql<number>`coalesce(max(${sharedBlock.position}) + 1, 0)::int` })
      .from(sharedBlock)
      .where(
        and(
          eq(sharedBlock.workspaceId, workspaceId),
          eq(sharedBlock.sectionKind, body.sectionKind),
        ),
      );
    const [row] = await this.tx
      .insert(sharedBlock)
      .values({
        workspaceId,
        sectionKind: body.sectionKind,
        name: body.name,
        position,
        createdBy: caller.userId,
      })
      .returning();
    return this.viewOf(caller, workspaceId, row!);
  }

  async get(caller: Caller, workspaceId: string, blockId: string): Promise<SharedBlockView> {
    return this.viewOf(caller, workspaceId, await this.load(workspaceId, blockId));
  }

  async update(
    caller: Caller,
    workspaceId: string,
    blockId: string,
    body: UpdateSharedBlockBody,
  ): Promise<SharedBlockView> {
    const row = await this.load(workspaceId, blockId);
    await this.bump(row, body.revision, {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.position !== undefined ? { position: body.position } : {}),
    });
    return this.get(caller, workspaceId, blockId);
  }

  async createItem(
    caller: Caller,
    workspaceId: string,
    blockId: string,
    body: CreateBlockItemBody,
  ): Promise<SharedBlockView> {
    const row = await this.load(workspaceId, blockId);
    if (body.mediaId) await this.assertMedia(workspaceId, body.mediaId, body.kind);
    await this.bump(row, body.revision);
    const [{ position } = { position: 0 }] = await this.tx
      .select({ position: sql<number>`coalesce(max(${guideItem.position}) + 1, 0)::int` })
      .from(guideItem)
      .where(eq(guideItem.sharedBlockId, row.id));
    const now = new Date();
    const [item] = await this.tx
      .insert(guideItem)
      .values({
        workspaceId,
        sharedBlockId: row.id,
        kind: body.kind,
        position,
        source: "host",
        reviewedAt: now,
        reviewedBy: caller.userId,
        sourceLanguage: body.language,
        mediaId: body.mediaId ?? null,
        recommendation: body.recommendation ?? null,
        updatedBy: caller.userId,
      })
      .returning({ id: guideItem.id });
    if (body.doc)
      await this.writeText(workspaceId, row.id, item!.id, body.language, body.doc, true);
    await this.refreshUnpublished(row);
    return this.get(caller, workspaceId, blockId);
  }

  async updateItem(
    caller: Caller,
    workspaceId: string,
    itemId: string,
    body: UpdateBlockItemBody,
  ): Promise<SharedBlockView> {
    const { row, item } = await this.itemOf(workspaceId, itemId);
    await this.bump(row, body.revision);
    if (body.doc) {
      await this.writeText(
        workspaceId,
        row.id,
        item.id,
        body.language,
        body.doc,
        body.language === item.sourceLanguage,
      );
    }
    await this.tx
      .update(guideItem)
      .set({
        reviewedAt: new Date(),
        reviewedBy: caller.userId,
        updatedBy: caller.userId,
        ...(body.recommendation ? { recommendation: body.recommendation } : {}),
      })
      .where(eq(guideItem.id, item.id));
    await this.refreshUnpublished(row);
    return this.get(caller, workspaceId, row.id);
  }

  async deleteItem(
    caller: Caller,
    workspaceId: string,
    itemId: string,
    revision: number,
  ): Promise<SharedBlockView> {
    const { row, item } = await this.itemOf(workspaceId, itemId);
    await this.bump(row, revision);
    await this.tx.delete(guideItem).where(eq(guideItem.id, item.id));
    await this.refreshUnpublished(row);
    return this.get(caller, workspaceId, row.id);
  }

  async approveItem(
    caller: Caller,
    workspaceId: string,
    itemId: string,
    revision: number,
  ): Promise<SharedBlockView> {
    const { row, item } = await this.itemOf(workspaceId, itemId);
    await this.bump(row, revision);
    await this.tx
      .update(guideItem)
      .set({ reviewedAt: new Date(), reviewedBy: caller.userId })
      .where(eq(guideItem.id, item.id));
    await this.refreshUnpublished(row);
    return this.get(caller, workspaceId, row.id);
  }

  /** Publishes the block and updates every inheriting published guide (FR-060). */
  async publish(
    caller: Caller,
    workspaceId: string,
    blockId: string,
  ): Promise<SharedBlockPublishResult> {
    const row = await this.load(workspaceId, blockId);
    await publishBlockDraft(this.tx, row, await this.draftItems(row), caller.userId, new Date());
    await this.refreshHouses(workspaceId, await this.inheritingHouses(workspaceId, row.id));
    const guidesToUpdate = await this.inheritingPublishedGuides(workspaceId, row.id);
    await this.jobs.send(
      JOB_QUEUES.sharedBlockPublish,
      { workspaceId, sharedBlockId: row.id, change: "published" } satisfies SharedBlockPublishJob,
      { retryLimit: 3, retryBackoff: true },
    );
    await this.securityLog.record({
      type: "shared_block.published",
      outcome: "success",
      actorUserId: caller.userId,
      workspaceId,
      targetType: "shared_block",
      targetId: row.id,
      metadata: {
        sharedBlockId: row.id,
        sectionKind: row.sectionKind,
        guidesUpdated: guidesToUpdate,
      },
    });
    return { publishedRevision: row.revision, guidesToUpdate };
  }

  /** Removes the block from every draft at once and from published guides by the fan-out. */
  async remove(caller: Caller, workspaceId: string, blockId: string): Promise<void> {
    const row = await this.load(workspaceId, blockId);
    const guidesToUpdate = await this.inheritingPublishedGuides(workspaceId, row.id);
    const houses = await this.inheritingHouses(workspaceId, row.id);
    await this.tx.delete(sharedBlock).where(eq(sharedBlock.id, row.id));
    await this.refreshHouses(workspaceId, houses);
    await this.jobs.send(
      JOB_QUEUES.sharedBlockPublish,
      { workspaceId, sharedBlockId: row.id, change: "deleted" } satisfies SharedBlockPublishJob,
      { retryLimit: 3, retryBackoff: true },
    );
    await this.securityLog.record({
      type: "shared_block.deleted",
      outcome: "success",
      actorUserId: caller.userId,
      workspaceId,
      targetType: "shared_block",
      targetId: row.id,
      metadata: {
        sharedBlockId: row.id,
        sectionKind: row.sectionKind,
        guidesUpdated: guidesToUpdate,
      },
    });
  }

  /** Which properties inherit, override (a copy) or exclude it, and whether new ones get it (FR-062). */
  async properties(workspaceId: string, blockId: string): Promise<SharedBlockProperties> {
    const row = await this.load(workspaceId, blockId);
    const rows = await this.tx
      .select({
        propertyId: property.id,
        name: property.name,
        mode: guideSharedLink.mode,
      })
      .from(property)
      .innerJoin(guide, eq(guide.propertyId, property.id))
      .leftJoin(
        guideSharedLink,
        and(eq(guideSharedLink.guideId, guide.id), eq(guideSharedLink.sharedBlockId, row.id)),
      )
      .where(and(eq(property.workspaceId, workspaceId), eq(property.status, "active")))
      .orderBy(asc(property.name));
    return {
      inherit: rows
        .filter((entry) => !entry.mode)
        .map((entry) => ({ propertyId: entry.propertyId, name: entry.name })),
      override: rows
        .filter((entry) => entry.mode === "override")
        .map((entry) => ({ propertyId: entry.propertyId, name: entry.name })),
      exclude: rows
        .filter((entry) => entry.mode === "exclude")
        .map((entry) => ({ propertyId: entry.propertyId, name: entry.name })),
      allProperties: row.allProperties,
    };
  }

  /**
   * Spec 032b R4: the houses a block reaches. A ticked house shows it again, and its own copy, if
   * it made one, gives way; an unticked house gets an exclude link, and a copy stays. Changes reach
   * published guides when the block is next published.
   */
  async setHouses(
    caller: Caller,
    workspaceId: string,
    blockId: string,
    body: SharedBlockHousesBody,
  ): Promise<SharedBlockProperties> {
    const row = await this.load(workspaceId, blockId);
    const houses = await this.tx
      .select({ guideId: guide.id, propertyId: property.id, mode: guideSharedLink.mode })
      .from(guide)
      .innerJoin(property, eq(property.id, guide.propertyId))
      .leftJoin(
        guideSharedLink,
        and(eq(guideSharedLink.guideId, guide.id), eq(guideSharedLink.sharedBlockId, row.id)),
      )
      .where(and(eq(guide.workspaceId, workspaceId), eq(property.status, "active")));
    if (body.propertyIds.some((id) => !houses.some((house) => house.propertyId === id))) {
      throw new ApiProblem(404, "not_found");
    }
    // «Todas las casas, también las nuevas» reaches every house, whatever was ticked (032b audit).
    const chosen = new Set(
      body.allProperties ? houses.map((house) => house.propertyId) : body.propertyIds,
    );
    const ticked = houses.filter((house) => chosen.has(house.propertyId) && house.mode);
    if (ticked.length > 0) {
      const guideIds = ticked.map((house) => house.guideId);
      await this.tx
        .delete(guideSharedLink)
        .where(
          and(
            eq(guideSharedLink.sharedBlockId, row.id),
            inArray(guideSharedLink.guideId, guideIds),
          ),
        );
      // A house's copy gives way to the shared block again.
      await this.tx.execute(sql`
        DELETE FROM guide_item i USING guide_section s
         WHERE i.section_id = s.id AND i.copied_from_block_id = ${row.id}
           AND s.guide_id IN (${sql.join(
             guideIds.map((id) => sql`${id}::uuid`),
             sql`, `,
           )})`);
    }
    const unticked = houses.filter((house) => !chosen.has(house.propertyId) && !house.mode);
    if (unticked.length > 0) {
      // Two saves at once may add the same link; the second one keeps the first.
      await this.tx
        .insert(guideSharedLink)
        .values(
          unticked.map((house) => ({
            guideId: house.guideId,
            sharedBlockId: row.id,
            workspaceId,
            mode: "exclude" as const,
            createdBy: caller.userId,
          })),
        )
        .onConflictDoNothing();
    }
    await this.tx
      .update(sharedBlock)
      .set({ allProperties: body.allProperties })
      .where(eq(sharedBlock.id, row.id));
    // Each house's draft gained or lost the block; its published guide follows at the next publish.
    await this.refreshHouses(
      workspaceId,
      [...ticked, ...unticked].map((house) => house.propertyId),
      true,
    );
    await this.securityLog.record({
      type: "shared_block.houses_changed",
      outcome: "success",
      actorUserId: caller.userId,
      workspaceId,
      targetType: "shared_block",
      targetId: row.id,
      metadata: {
        sharedBlockId: row.id,
        sectionKind: row.sectionKind,
        houses: chosen.size,
        allProperties: body.allProperties,
      },
    });
    return this.properties(workspaceId, blockId);
  }

  /** The active houses whose draft shows the block (no exclude link and no copy of their own). */
  private async inheritingHouses(workspaceId: string, blockId: string): Promise<string[]> {
    const rows = await this.tx
      .select({ propertyId: property.id })
      .from(guide)
      .innerJoin(property, eq(property.id, guide.propertyId))
      .where(
        and(
          eq(guide.workspaceId, workspaceId),
          eq(property.status, "active"),
          sql`NOT EXISTS (SELECT 1 FROM guide_shared_link l WHERE l.guide_id = ${guide.id} AND l.shared_block_id = ${blockId})`,
        ),
      );
    return rows.map((entry) => entry.propertyId);
  }

  /**
   * Spec 032c R9 (audit N2): each house's stored score, which the house grid and «Guía sin
   * terminar» read, counts its shared blocks. A publish or a delete reaches published guides by
   * the fan-out, so «Cambios sin publicar» stays; a change of houses changes their drafts only.
   */
  private async refreshHouses(
    workspaceId: string,
    propertyIds: readonly string[],
    draftChanged = false,
  ): Promise<void> {
    for (const propertyId of propertyIds) {
      await this.guides.recompute(await this.views.load(workspaceId, propertyId), {
        draftChanged,
      });
    }
  }

  private async inheritingPublishedGuides(workspaceId: string, blockId: string): Promise<number> {
    const [{ count } = { count: 0 }] = await this.tx
      .select({ count: sql<number>`count(*)::int` })
      .from(guide)
      .where(
        and(
          eq(guide.workspaceId, workspaceId),
          eq(guide.status, "published"),
          isNotNull(guide.publishedVersionId),
          sql`NOT EXISTS (SELECT 1 FROM guide_shared_link l WHERE l.guide_id = ${guide.id} AND l.shared_block_id = ${blockId})`,
        ),
      );
    return count;
  }

  /** A block text: the source, or a reviewed translation; other languages follow the source. */
  private async writeText(
    workspaceId: string,
    blockId: string,
    itemId: string,
    language: Language,
    doc: GuideDocument,
    isSource: boolean,
  ): Promise<void> {
    const values = {
      doc,
      textLength: documentTextLength(doc),
      origin: isSource ? ("source" as const) : ("reviewed" as const),
      state: "current" as const,
      pendingReason: null,
    };
    await this.tx
      .insert(guideItemText)
      .values({ itemId, language, workspaceId, ...values })
      .onConflictDoUpdate({ target: [guideItemText.itemId, guideItemText.language], set: values });
    if (!isSource) return;
    for (const other of BLOCK_LANGUAGES.filter((candidate) => candidate !== language)) {
      await this.tx
        .insert(guideItemText)
        .values({
          itemId,
          language: other,
          workspaceId,
          doc: null,
          origin: "machine",
          state: "stale",
        })
        .onConflictDoUpdate({
          target: [guideItemText.itemId, guideItemText.language],
          set: {
            state: sql`CASE WHEN ${guideItemText.origin} = 'reviewed' THEN 'out_of_date' ELSE 'stale' END`,
            pendingReason: null,
          },
        });
      // Blocks are translated once per workspace, like sections (research R7).
      await this.jobs.send(
        JOB_QUEUES.guideTranslate,
        { workspaceId, sharedBlockId: blockId, language: other } satisfies GuideTranslateJob,
        {
          startAfter: TRANSLATE_DEBOUNCE_SECONDS,
          singletonKey: `${blockId}:${other}`,
          retryLimit: 3,
          retryBackoff: true,
        },
      );
    }
  }

  /** The block's reviewed draft items, as a publish stores them. */
  private async draftItems(row: BlockRow) {
    const items = await this.tx
      .select()
      .from(guideItem)
      .where(eq(guideItem.sharedBlockId, row.id))
      .orderBy(asc(guideItem.position));
    const texts = items.length
      ? await this.tx
          .select()
          .from(guideItemText)
          .where(
            inArray(
              guideItemText.itemId,
              items.map((item) => item.id),
            ),
          )
      : [];
    return blockSnapshotItems(items, texts);
  }

  /**
   * Spec 032c R8: a published block has unpublished changes only while its draft differs from
   * its published snapshot, so an edit undone by hand clears it.
   */
  private async refreshUnpublished(row: BlockRow): Promise<void> {
    if (row.status !== "published") return;
    const published = (row.publishedSnapshot as { items?: unknown } | null)?.items ?? null;
    const hasUnpublishedChanges = hashOf(await this.draftItems(row)) !== hashOf(published);
    await this.tx
      .update(sharedBlock)
      .set({ hasUnpublishedChanges })
      .where(eq(sharedBlock.id, row.id));
  }

  private async bump(
    row: BlockRow,
    expected: number,
    changes: Partial<typeof sharedBlock.$inferInsert> = {},
  ): Promise<void> {
    const updated = await this.tx
      .update(sharedBlock)
      .set({ ...changes, revision: sql`${sharedBlock.revision} + 1` })
      .where(and(eq(sharedBlock.id, row.id), eq(sharedBlock.revision, expected)))
      .returning({ id: sharedBlock.id });
    if (updated.length === 0) {
      throw new ApiProblem(409, "section_changed", undefined, {
        details: { revision: row.revision },
      });
    }
  }

  private async assertMedia(
    workspaceId: string,
    mediaId: string,
    kind: CreateBlockItemBody["kind"],
  ): Promise<void> {
    const [row] = await this.tx
      .select({ kind: mediaObject.kind, status: mediaObject.status })
      .from(mediaObject)
      .where(and(eq(mediaObject.id, mediaId), eq(mediaObject.workspaceId, workspaceId)))
      .limit(1);
    if (!row) {
      throw await this.crossTenant.notFoundInRequest(this.tx, workspaceId, "media_object", mediaId);
    }
    if (row.kind !== kind || row.status === "rejected") {
      throw new ApiProblem(422, "validation_failed", "This media cannot be added here.", {
        fields: { mediaId: ["Wrong kind or rejected"] },
      });
    }
  }

  private async load(workspaceId: string, blockId: string): Promise<BlockRow> {
    const [row] = await this.tx
      .select()
      .from(sharedBlock)
      .where(and(eq(sharedBlock.id, blockId), eq(sharedBlock.workspaceId, workspaceId)))
      .limit(1);
    if (!row) {
      throw await this.crossTenant.notFoundInRequest(this.tx, workspaceId, "shared_block", blockId);
    }
    return row;
  }

  private async itemOf(workspaceId: string, itemId: string) {
    const [item] = await this.tx
      .select()
      .from(guideItem)
      .where(and(eq(guideItem.id, itemId), eq(guideItem.workspaceId, workspaceId)))
      .limit(1);
    if (!item?.sharedBlockId) {
      throw await this.crossTenant.notFoundInRequest(this.tx, workspaceId, "guide_item", itemId);
    }
    return { row: await this.load(workspaceId, item.sharedBlockId), item };
  }

  private async viewOf(
    caller: Caller,
    workspaceId: string,
    row: BlockRow,
  ): Promise<SharedBlockView> {
    const items = await this.tx
      .select()
      .from(guideItem)
      .where(eq(guideItem.sharedBlockId, row.id))
      .orderBy(asc(guideItem.position));
    const ids = items.map((item) => item.id);
    const texts = ids.length
      ? await this.tx.select().from(guideItemText).where(inArray(guideItemText.itemId, ids))
      : [];
    const mediaIds = items.map((item) => item.mediaId).filter((id): id is string => !!id);
    const media = mediaIds.length
      ? await this.tx.select().from(mediaObject).where(inArray(mediaObject.id, mediaIds))
      : [];
    const counts = await this.counts(workspaceId);
    return {
      ...this.summaryOf(row, counts),
      items: await Promise.all(items.map((item) => this.views.itemView({ texts, media }, item))),
      languages: [...BLOCK_LANGUAGES],
      canEdit: caller.role === "owner" || caller.role === "admin",
    };
  }
}
