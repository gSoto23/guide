import { Injectable } from "@nestjs/common";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type {
  CompletenessView,
  CodeWarning,
  CreateItemBody,
  CreateSectionBody,
  GuideDocument,
  GuideView,
  OrderItemsBody,
  OrderSectionsBody,
  SectionWriteResult,
  ShareSectionBody,
  TopicMarkBody,
  TranslationActionBody,
  UpdateItemBody,
  UpdateSectionBody,
} from "@guidesk/contracts";
import { documentLockedFieldIds, documentPlainText, documentTextLength } from "@guidesk/contracts";
import {
  guide,
  guideItem,
  guideItemText,
  guideSection,
  guideSharedLink,
  guideTopicMark,
  guideVersion,
  mediaObject,
  property,
  sharedBlock,
  BLOCK_LANGUAGES,
} from "@guidesk/db";
import {
  afterHostReview,
  afterKeep,
  afterSourceChange,
  afterTranslateAgain,
  docBlockTexts,
  docPlainText,
  FIXED_BLOCK_KIND,
  isGuideTopicId,
  itemTextFits,
  JOB_QUEUES,
  keepsFixedFirst,
  MAX_CUSTOM_SECTIONS,
  MAX_IMAGES_PER_SECTION,
  MAX_SECTION_TEXT_LENGTH,
  MAX_SHARED_BLOCKS,
  MAX_VIDEOS_PER_SECTION,
  redactRestrictedValues,
  textHash,
  TRANSLATE_DEBOUNCE_SECONDS,
  type GuideDraftJob,
  type GuideItemKind,
  type GuideTranslateJob,
  type SegDocument,
} from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { JobQueueService } from "../jobs/job-queue.service.js";
import { SecurityLogService } from "../security-log/security-log.service.js";
import { CrossTenantService } from "../tenancy/cross-tenant.js";
import { SECTION_TITLES } from "./section-titles.js";
import { GuideLimitsService } from "./guide-limits.service.js";
import {
  blockDiffers,
  GuideViewService,
  type Caller,
  type GuideContext,
} from "./guide-view.service.js";
import { draftSnapshot, hashOf } from "./snapshot-hash.js";
import { lockSharedBlockCount } from "../shared-blocks/block-count-lock.js";

type Language = "es" | "en";

/**
 * Guide writes (feature 003 contract "Guide and sections" and "Items"): sections, items,
 * approvals, order, and topic marks. Every write checks the section's revision (FR-012), keeps
 * section statuses and completeness current (FR-013, FR-031), and marks a published guide as
 * having unpublished changes (FR-053). Writes never change a published version (FR-052).
 */
@Injectable()
export class GuidesService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly views: GuideViewService,
    private readonly crossTenant: CrossTenantService,
    private readonly jobs: JobQueueService,
    private readonly limits: GuideLimitsService,
    private readonly securityLog: SecurityLogService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /**
   * The guide screen. Starts the AI part of the draft the first time a manager opens it (R16). It
   * also brings the stored score and «cambios sin publicar» up to date for the property grid. A
   * shared block, its publish fan-out or the house's facts can change them without an edit here
   * (spec 032c FR-027, R9).
   */
  async get(caller: Caller, workspaceId: string, propertyId: string): Promise<GuideView> {
    const ctx = await this.views.load(workspaceId, propertyId);
    // Not support (spec 046): opening a page is no change to record or email, and the AI draft
    // waits for the host.
    const manager = caller.role === "owner" || caller.role === "admin";
    if (manager) {
      const score = this.views.completeness(ctx).guide;
      if (ctx.guide.completeness !== score) {
        await this.tx.update(guide).set({ completeness: score }).where(eq(guide.id, ctx.guide.id));
        ctx.guide.completeness = score;
      }
      // 032c staging Day 2: a shared block's translation that lands after its publish changes
      // its draft with no write here, so the blocks' flags are brought up to date too.
      for (const block of ctx.blocks) {
        if (block.status !== "published") continue;
        const differs = blockDiffers(ctx, block);
        if (differs !== block.hasUnpublishedChanges) {
          await this.tx
            .update(sharedBlock)
            .set({ hasUnpublishedChanges: differs })
            .where(eq(sharedBlock.id, block.id));
          block.hasUnpublishedChanges = differs;
        }
      }
      // Both ways (032c staging F3): a fan-out or a block's change can leave it on or off.
      if (ctx.guide.publishedVersionId) {
        const differs = await this.differsFromPublished(ctx);
        if (ctx.guide.hasUnpublishedChanges !== differs) {
          await this.tx
            .update(guide)
            .set({ hasUnpublishedChanges: differs })
            .where(eq(guide.id, ctx.guide.id));
          ctx.guide.hasUnpublishedChanges = differs;
        }
      }
    }
    if (ctx.guide.draftState === "pending" && manager) {
      await this.tx.update(guide).set({ draftState: "drafting" }).where(eq(guide.id, ctx.guide.id));
      await this.jobs.send(
        JOB_QUEUES.guideDraft,
        { guideId: ctx.guide.id, workspaceId } satisfies GuideDraftJob,
        { startAfter: 1, retryLimit: 3, retryBackoff: true, singletonKey: ctx.guide.id },
      );
      ctx.guide.draftState = "drafting";
    }
    return this.views.view(ctx, caller);
  }

  // Sections -----------------------------------------------------------------------------------

  /** Scores and the missing topics, heaviest first, with the host's marks (FR-030, FR-033). */
  async completeness(workspaceId: string, propertyId: string): Promise<CompletenessView> {
    const ctx = await this.views.load(workspaceId, propertyId);
    const result = this.views.completeness(ctx);
    return {
      guide: result.guide,
      sections: Object.fromEntries(
        Object.entries(result.sections).map(([kind, section]) => [kind, section?.score ?? 0]),
      ),
      missing: result.missing,
      marks: ctx.marks,
    };
  }

  async createSection(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    body: CreateSectionBody,
  ): Promise<SectionWriteResult> {
    const ctx = await this.views.load(workspaceId, propertyId);
    if (ctx.sections.filter((section) => section.kind === "custom").length >= MAX_CUSTOM_SECTIONS) {
      throw new ApiProblem(422, "section_limit", undefined, {
        details: { limit: MAX_CUSTOM_SECTIONS },
      });
    }
    const position =
      body.position ?? Math.max(-1, ...ctx.sections.map((section) => section.position)) + 1;
    const [row] = await this.tx
      .insert(guideSection)
      .values({
        workspaceId,
        guideId: ctx.guide.id,
        kind: "custom",
        title: body.title,
        position,
        updatedBy: caller.userId,
      })
      .returning({ id: guideSection.id });
    return this.finish(workspaceId, propertyId, row!.id);
  }

  async updateSection(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    sectionId: string,
    body: UpdateSectionBody,
  ): Promise<SectionWriteResult> {
    const { section } = await this.sectionOf(workspaceId, propertyId, sectionId);
    if (body.title && section.kind !== "custom") {
      throw new ApiProblem(422, "validation_failed", "Only custom sections have a title.", {
        fields: { title: ["Only custom sections have a title"] },
      });
    }
    if (body.hidden !== undefined && section.kind === "custom") {
      throw new ApiProblem(422, "validation_failed", "Custom sections are deleted, not hidden.", {
        fields: { hidden: ["Only default sections can be hidden"] },
      });
    }
    // Spec 032b R3: «Bienvenida y check-in» is always shown.
    if (body.hidden && section.kind === FIXED_BLOCK_KIND) {
      throw new ApiProblem(422, "fixed_block");
    }
    if (body.coverMediaId) await this.assertCover(body.coverMediaId);
    await this.bump(caller, sectionId, body.revision, {
      ...(body.title ? { title: body.title } : {}),
      ...(body.hidden !== undefined ? { hidden: body.hidden } : {}),
      ...(body.coverMediaId !== undefined ? { coverMediaId: body.coverMediaId } : {}),
    });
    return this.finish(workspaceId, propertyId, sectionId);
  }

  /**
   * A block photo is a ready image the workspace uploaded (spec 032b R2). The read runs under the
   * caller's row-level security, so another workspace's media is simply not found.
   */
  private async assertCover(mediaId: string): Promise<void> {
    const [media] = await this.tx
      .select({ kind: mediaObject.kind, status: mediaObject.status })
      .from(mediaObject)
      .where(eq(mediaObject.id, mediaId))
      .limit(1);
    if (media?.kind !== "image" || media.status !== "ready") {
      throw new ApiProblem(422, "invalid_media");
    }
  }

  async orderSections(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    body: OrderSectionsBody,
  ): Promise<GuideView> {
    const ctx = await this.views.load(workspaceId, propertyId);
    const ids = new Set(ctx.sections.map((section) => section.id));
    if (body.sectionIds.length !== ids.size || !body.sectionIds.every((id) => ids.has(id))) {
      throw new ApiProblem(422, "validation_failed", "List every section of the guide once.", {
        fields: { sectionIds: ["List every section of the guide once"] },
      });
    }
    if (!keepsFixedFirst(body.sectionIds, ctx.sections)) {
      throw new ApiProblem(422, "fixed_block");
    }
    for (const [position, id] of body.sectionIds.entries()) {
      await this.tx
        .update(guideSection)
        .set({ position, updatedBy: caller.userId })
        .where(eq(guideSection.id, id));
    }
    await this.recompute(await this.views.load(workspaceId, propertyId));
    return this.get(caller, workspaceId, propertyId);
  }

  async deleteSection(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    sectionId: string,
  ): Promise<GuideView> {
    const { section } = await this.sectionOf(workspaceId, propertyId, sectionId);
    if (section.kind !== "custom") {
      throw new ApiProblem(
        422,
        "validation_failed",
        "Default sections can be hidden, not deleted.",
      );
    }
    await this.tx.delete(guideSection).where(eq(guideSection.id, sectionId));
    await this.recompute(await this.views.load(workspaceId, propertyId));
    return this.get(caller, workspaceId, propertyId);
  }

  async approveSection(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    sectionId: string,
    revision: number,
  ): Promise<SectionWriteResult> {
    const { ctx } = await this.sectionOf(workspaceId, propertyId, sectionId);
    const pending = ctx.items.filter(
      (item) => item.sectionId === sectionId && item.reviewedAt === null,
    );
    if (pending.some((item) => item.kind === "recommendation" && !item.recommendation?.benefit)) {
      throw new ApiProblem(422, "benefit_required");
    }
    await this.bump(caller, sectionId, revision);
    if (pending.length > 0) {
      await this.tx
        .update(guideItem)
        .set({ reviewedAt: new Date(), reviewedBy: caller.userId, updatedBy: caller.userId })
        .where(and(eq(guideItem.sectionId, sectionId), isNull(guideItem.reviewedAt)));
    }
    return this.finish(workspaceId, propertyId, sectionId);
  }

  /**
   * Drafts a section again from the listing content (FR-007); results arrive unreviewed. Each
   * request is one AI-help action of the property's month (spec 027 FR-037), taken before the
   * daily limit, so a refused one uses neither. A section already waiting for its redraft is
   * refused with `already_queued` before either is taken. Two requests at the same instant can
   * both pass that check; the second one's send then finds the job and is refused too, which
   * gives its AI-help action back with the transaction (the daily count, on its own handle, stays).
   */
  async redraftSection(workspaceId: string, propertyId: string, sectionId: string): Promise<void> {
    const { ctx, section } = await this.sectionOf(workspaceId, propertyId, sectionId);
    if (section.kind === "custom") {
      throw new ApiProblem(422, "validation_failed", "Custom sections have no listing content.");
    }
    if (await this.jobs.isQueued(JOB_QUEUES.guideDraft, sectionId)) {
      throw new ApiProblem(409, "already_queued", "This block is already being drafted again.");
    }
    await this.limits.consumeAiHelp(workspaceId, propertyId);
    await this.limits.consumeAi(workspaceId);
    const queued = await this.jobs.send(
      JOB_QUEUES.guideDraft,
      { guideId: ctx.guide.id, workspaceId, sectionId, limitTaken: true } satisfies GuideDraftJob,
      // Keyed by section: on the `stately` queue, unkeyed redrafts shared one slot, so a redraft
      // sent while another account's waited was dropped yet still counted (spec 027 FR-037).
      { startAfter: 1, retryLimit: 3, retryBackoff: true, singletonKey: sectionId },
    );
    if (queued === null) {
      throw new ApiProblem(409, "already_queued", "This block is already being drafted again.");
    }
  }

  // Items --------------------------------------------------------------------------------------

  async createItem(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    sectionId: string,
    body: CreateItemBody,
  ): Promise<SectionWriteResult> {
    const { ctx } = await this.sectionOf(workspaceId, propertyId, sectionId);
    this.assertLanguage(ctx, body.language);
    const sectionItems = ctx.items.filter((item) => item.sectionId === sectionId);
    if (body.kind === "image" || body.kind === "video") {
      await this.assertMedia(workspaceId, body.mediaId!, body.kind);
      const limit = body.kind === "image" ? MAX_IMAGES_PER_SECTION : MAX_VIDEOS_PER_SECTION;
      if (sectionItems.filter((item) => item.kind === body.kind).length >= limit) {
        throw new ApiProblem(422, "item_limit", undefined, { details: { limit } });
      }
    }
    // Spec 026 (R14): a document's PDF, and a step's optional photo.
    if (body.kind === "document") await this.assertMedia(workspaceId, body.mediaId!, "document");
    if (body.kind === "step" && body.mediaId) {
      await this.assertMedia(workspaceId, body.mediaId, "image");
    }
    if (body.kind === "recommendation" && !body.recommendation?.benefit) {
      throw new ApiProblem(422, "benefit_required");
    }
    if (body.doc) {
      this.assertItemText(body.kind, body.doc);
      this.assertTextLength(ctx, sectionId, body.language, body.doc);
    }
    await this.bump(caller, sectionId, body.revision);
    const position =
      body.position ?? Math.max(-1, ...sectionItems.map((item) => item.position)) + 1;
    const now = new Date();
    const [row] = await this.tx
      .insert(guideItem)
      .values({
        workspaceId,
        sectionId,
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
    if (body.doc) {
      await this.tx.insert(guideItemText).values({
        itemId: row!.id,
        language: body.language,
        workspaceId,
        doc: body.doc,
        textLength: documentTextLength(body.doc),
        origin: "source",
        state: "current",
      });
      await this.followSource(ctx, sectionId, row!.id, body.language, body.doc);
    }
    return this.finish(
      workspaceId,
      propertyId,
      sectionId,
      row!.id,
      this.warningsOf(body.doc, body.language),
    );
  }

  async updateItem(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    itemId: string,
    body: UpdateItemBody,
  ): Promise<SectionWriteResult> {
    const { ctx, item } = await this.itemOf(workspaceId, propertyId, itemId);
    this.assertLanguage(ctx, body.language);
    if (item.kind === "fact") {
      throw new ApiProblem(422, "validation_failed", "Facts change in the property details.");
    }
    if (body.recommendation && item.kind !== "recommendation") {
      throw new ApiProblem(422, "validation_failed", "Only recommendations have details.");
    }
    const recommendation = body.recommendation ?? item.recommendation;
    if (item.kind === "recommendation" && !recommendation?.benefit) {
      throw new ApiProblem(422, "benefit_required");
    }
    if (body.mediaId !== undefined && item.kind !== "step") {
      throw new ApiProblem(422, "validation_failed", "Only a step's photo changes here.", {
        fields: { mediaId: ["Only steps"] },
      });
    }
    if (body.mediaId) await this.assertMedia(workspaceId, body.mediaId, "image");
    if (body.doc) {
      this.assertItemText(item.kind, body.doc);
      this.assertTextLength(ctx, item.sectionId!, body.language, body.doc, item.id);
    }
    await this.bump(caller, item.sectionId!, body.revision);
    const now = new Date();
    let ack = item.codeWarningAck;
    if (body.doc) {
      const isSource = body.language === item.sourceLanguage;
      const existing = ctx.texts.find(
        (text) => text.itemId === item.id && text.language === body.language,
      );
      const sourceText = isSource
        ? body.doc
        : (ctx.texts.find(
            (text) => text.itemId === item.id && text.language === item.sourceLanguage,
          )?.doc as GuideDocument | undefined);
      const values = {
        doc: body.doc,
        textLength: documentTextLength(body.doc),
        origin: isSource ? ("source" as const) : ("reviewed" as const),
        state: "current" as const,
        pendingReason: null,
        sourceHash: !isSource && sourceText ? textHash(JSON.stringify(sourceText)) : null,
      };
      if (existing) {
        await this.tx
          .update(guideItemText)
          .set(values)
          .where(and(eq(guideItemText.itemId, item.id), eq(guideItemText.language, body.language)));
      } else {
        await this.tx
          .insert(guideItemText)
          .values({ itemId: item.id, language: body.language, workspaceId, ...values });
      }
      if (isSource) {
        await this.followSource(ctx, item.sectionId!, item.id, body.language, body.doc);
      }
    }
    const sourceDoc =
      body.doc && body.language === item.sourceLanguage
        ? body.doc
        : (ctx.texts.find(
            (text) => text.itemId === item.id && text.language === item.sourceLanguage,
          )?.doc as GuideDocument | undefined);
    if (body.keepCodeWarning && sourceDoc) ack = textHash(docPlainText(sourceDoc as SegDocument));
    await this.tx
      .update(guideItem)
      .set({
        reviewedAt: now,
        reviewedBy: caller.userId,
        updatedBy: caller.userId,
        codeWarningAck: ack,
        ...(body.recommendation ? { recommendation: body.recommendation } : {}),
        ...(body.mediaId !== undefined ? { mediaId: body.mediaId } : {}),
      })
      .where(eq(guideItem.id, item.id));
    const warnings = body.keepCodeWarning ? [] : this.warningsOf(body.doc, body.language);
    return this.finish(workspaceId, propertyId, item.sectionId!, item.id, warnings);
  }

  async deleteItem(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    itemId: string,
    revision: number,
  ): Promise<SectionWriteResult> {
    const { item } = await this.itemOf(workspaceId, propertyId, itemId);
    if (item.kind === "fact")
      throw new ApiProblem(422, "validation_failed", "Facts cannot be removed.");
    await this.bump(caller, item.sectionId!, revision);
    await this.tx.delete(guideItem).where(eq(guideItem.id, item.id));
    return this.finish(workspaceId, propertyId, item.sectionId!);
  }

  async approveItem(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    itemId: string,
    revision: number,
  ): Promise<SectionWriteResult> {
    const { item } = await this.itemOf(workspaceId, propertyId, itemId);
    if (item.kind === "recommendation" && !item.recommendation?.benefit) {
      throw new ApiProblem(422, "benefit_required");
    }
    await this.bump(caller, item.sectionId!, revision);
    await this.tx
      .update(guideItem)
      .set({ reviewedAt: new Date(), reviewedBy: caller.userId, updatedBy: caller.userId })
      .where(eq(guideItem.id, item.id));
    return this.finish(workspaceId, propertyId, item.sectionId!, item.id);
  }

  async orderItems(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    sectionId: string,
    body: OrderItemsBody,
  ): Promise<SectionWriteResult> {
    const { ctx } = await this.sectionOf(workspaceId, propertyId, sectionId);
    const ids = new Set(
      ctx.items.filter((item) => item.sectionId === sectionId).map((item) => item.id),
    );
    if (body.itemIds.length !== ids.size || !body.itemIds.every((id) => ids.has(id))) {
      throw new ApiProblem(422, "validation_failed", "List every item of the section once.", {
        fields: { itemIds: ["List every item of the section once"] },
      });
    }
    await this.bump(caller, sectionId, body.revision);
    for (const [position, id] of body.itemIds.entries()) {
      await this.tx.update(guideItem).set({ position }).where(eq(guideItem.id, id));
    }
    return this.finish(workspaceId, propertyId, sectionId);
  }

  async markTopic(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    topicId: string,
    body: TopicMarkBody,
  ): Promise<GuideView> {
    if (!isGuideTopicId(topicId)) throw new ApiProblem(404, "not_found");
    const ctx = await this.views.load(workspaceId, propertyId);
    if (body.mark === null) {
      await this.tx
        .delete(guideTopicMark)
        .where(and(eq(guideTopicMark.guideId, ctx.guide.id), eq(guideTopicMark.topicId, topicId)));
    } else {
      await this.tx
        .insert(guideTopicMark)
        .values({
          guideId: ctx.guide.id,
          workspaceId,
          topicId,
          mark: body.mark,
          setBy: caller.userId,
        })
        .onConflictDoUpdate({
          target: [guideTopicMark.guideId, guideTopicMark.topicId],
          set: { mark: body.mark, setBy: caller.userId, setAt: new Date() },
        });
    }
    await this.recompute(await this.views.load(workspaceId, propertyId));
    return this.get(caller, workspaceId, propertyId);
  }

  // Helpers ------------------------------------------------------------------------------------

  private async sectionOf(workspaceId: string, propertyId: string, sectionId: string) {
    const ctx = await this.views.load(workspaceId, propertyId);
    const section = ctx.sections.find((candidate) => candidate.id === sectionId);
    if (!section)
      throw await this.crossTenant.notFoundInRequest(
        this.tx,
        workspaceId,
        "guide_section",
        sectionId,
      );
    return { ctx, section };
  }

  private async itemOf(workspaceId: string, propertyId: string, itemId: string) {
    const ctx = await this.views.load(workspaceId, propertyId);
    const item = ctx.items.find((candidate) => candidate.id === itemId);
    if (!item)
      throw await this.crossTenant.notFoundInRequest(this.tx, workspaceId, "guide_item", itemId);
    return { ctx, item };
  }

  private assertLanguage(ctx: GuideContext, language: Language): void {
    if (!ctx.property.guideLanguages.includes(language)) {
      throw new ApiProblem(422, "validation_failed", "This language is not a guide language.", {
        fields: { language: ["Not a guide language of this property"] },
      });
    }
  }

  private async assertMedia(
    workspaceId: string,
    mediaId: string,
    kind: "image" | "video" | "document",
  ): Promise<void> {
    const [row] = await this.tx
      .select({ kind: mediaObject.kind, status: mediaObject.status })
      .from(mediaObject)
      .where(and(eq(mediaObject.id, mediaId), eq(mediaObject.workspaceId, workspaceId)))
      .limit(1);
    if (!row)
      throw await this.crossTenant.notFoundInRequest(this.tx, workspaceId, "media_object", mediaId);
    if (row.kind !== kind || row.status === "rejected") {
      throw new ApiProblem(422, "validation_failed", "This media cannot be added here.", {
        fields: { mediaId: ["Wrong kind or rejected"] },
      });
    }
  }

  /** Spec 026 (R14): a step's title and line, a document's title, a video's caption. */
  private assertItemText(kind: GuideItemKind, doc: GuideDocument): void {
    if (itemTextFits(kind, docBlockTexts(doc as SegDocument))) return;
    throw new ApiProblem(422, "validation_failed", "This text does not fit the item.", {
      fields: { doc: ["Too long or missing a title for this item"] },
    });
  }

  /** At most 20,000 characters per section and language (FR-010). */
  private assertTextLength(
    ctx: GuideContext,
    sectionId: string,
    language: Language,
    doc: GuideDocument,
    replacing?: string,
  ): void {
    const itemIds = new Set(
      ctx.items
        .filter((item) => item.sectionId === sectionId && item.id !== replacing)
        .map((item) => item.id),
    );
    const used = ctx.texts
      .filter((text) => itemIds.has(text.itemId) && text.language === language)
      .reduce((sum, text) => sum + text.textLength, 0);
    if (used + documentTextLength(doc) > MAX_SECTION_TEXT_LENGTH) {
      throw new ApiProblem(422, "text_too_long", undefined, {
        details: { limit: MAX_SECTION_TEXT_LENGTH },
      });
    }
  }

  /** Code warnings for saved text (FR-023); kinds and positions only, never the value. */
  private warningsOf(doc: GuideDocument | undefined, language: Language): CodeWarning[] {
    if (!doc) return [];
    return docBlockTexts(doc as SegDocument).flatMap((text, blockIndex) => {
      const match = redactRestrictedValues(text).matches[0];
      return match ? [{ kind: match.kind, language, blockIndex }] : [];
    });
  }

  /**
   * Other languages follow a source edit (FR-044, FR-046): machine texts become stale, reviewed
   * ones out of date, missing ones wait for their first translation, and one debounced
   * translation job per language is scheduled for the section (research R7).
   */
  private async followSource(
    ctx: GuideContext,
    sectionId: string,
    itemId: string,
    sourceLanguage: Language,
    sourceDoc: GuideDocument,
  ): Promise<void> {
    // An empty text has nothing to translate yet; its first words will schedule it.
    if (!documentPlainText(sourceDoc).trim()) return;
    const others = ctx.property.guideLanguages.filter((language) => language !== sourceLanguage);
    for (const language of others) {
      const text = ctx.texts.find(
        (candidate) => candidate.itemId === itemId && candidate.language === language,
      );
      if (!text) {
        await this.tx
          .insert(guideItemText)
          .values({
            itemId,
            language,
            workspaceId: ctx.workspaceId,
            doc: null,
            origin: "machine",
            state: "stale",
          })
          .onConflictDoNothing();
      } else if (text.origin !== "source") {
        const next = afterSourceChange({ origin: text.origin, state: text.state });
        await this.tx
          .update(guideItemText)
          .set({ state: next.state, origin: next.origin, pendingReason: null })
          .where(and(eq(guideItemText.itemId, itemId), eq(guideItemText.language, language)));
      }
      await this.scheduleTranslation(ctx.workspaceId, sectionId, language);
    }
  }

  /** One translation job per section and language, 20 seconds after the last save (R7). */
  private async scheduleTranslation(
    workspaceId: string,
    sectionId: string,
    language: Language,
  ): Promise<void> {
    await this.jobs.send(
      JOB_QUEUES.guideTranslate,
      { workspaceId, sectionId, language } satisfies GuideTranslateJob,
      {
        startAfter: TRANSLATE_DEBOUNCE_SECONDS,
        singletonKey: `${sectionId}:${language}`,
        retryLimit: 3,
        retryBackoff: true,
      },
    );
  }

  /** Translate again, keep as is, or mark reviewed (FR-045, FR-046). */
  async translationAction(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    itemId: string,
    language: Language,
    body: TranslationActionBody,
  ): Promise<SectionWriteResult> {
    // Spec 046: support does not ask for AI work; «Volver a traducir» stays the host's.
    if (caller.role === "support" && body.action === "translate_again") {
      throw new ApiProblem(403, "forbidden", "Support can't ask for a new translation.");
    }
    const { ctx, item } = await this.itemOf(workspaceId, propertyId, itemId);
    this.assertLanguage(ctx, language);
    if (language === item.sourceLanguage) {
      throw new ApiProblem(422, "validation_failed", "This is the item's own language.");
    }
    const text = ctx.texts.find(
      (candidate) => candidate.itemId === item.id && candidate.language === language,
    );
    const source = ctx.texts.find(
      (candidate) => candidate.itemId === item.id && candidate.language === item.sourceLanguage,
    );
    if (!source?.doc) throw new ApiProblem(422, "validation_failed", "Nothing to translate yet.");
    await this.bump(caller, item.sectionId!, body.revision);
    const current = {
      origin: (text?.origin === "reviewed" ? "reviewed" : "machine") as "machine" | "reviewed",
      state: text?.state ?? ("stale" as const),
    };
    if (body.action === "translate_again") {
      const next = afterTranslateAgain(current);
      await this.tx
        .insert(guideItemText)
        .values({
          itemId: item.id,
          language,
          workspaceId,
          doc: text?.doc ?? null,
          origin: next.origin,
          state: next.state,
        })
        .onConflictDoUpdate({
          target: [guideItemText.itemId, guideItemText.language],
          set: { state: next.state, pendingReason: null },
        });
      await this.scheduleTranslation(workspaceId, item.sectionId!, language);
    } else {
      if (!text?.doc) {
        throw new ApiProblem(422, "validation_failed", "There is no translation to keep yet.");
      }
      const next = body.action === "keep" ? afterKeep(current) : afterHostReview();
      await this.tx
        .update(guideItemText)
        .set({
          origin: next.origin,
          state: next.state,
          pendingReason: null,
          sourceHash: textHash(JSON.stringify(source.doc)),
        })
        .where(and(eq(guideItemText.itemId, item.id), eq(guideItemText.language, language)));
    }
    return this.finish(workspaceId, propertyId, item.sectionId!, item.id);
  }

  /**
   * «Compartir con otras propiedades» (spec 032b R4, FR-011 to FR-015): the block's own items move
   * into a new shared block. The chosen houses show it; with `allProperties` every house and new
   * ones do. The account's other houses get an exclude link. Facts stay with the house. The block goes
   * live when any of its houses publishes.
   */
  async shareSection(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    sectionId: string,
    body: ShareSectionBody,
  ): Promise<SectionWriteResult> {
    const { ctx, section } = await this.sectionOf(workspaceId, propertyId, sectionId);
    if (section.kind === "custom" || section.kind === FIXED_BLOCK_KIND) {
      throw new ApiProblem(422, "not_shareable", undefined, {
        details: { reason: section.kind === "custom" ? "custom" : "fixed_block" },
      });
    }
    const moving = ctx.items.filter(
      (item) => item.sectionId === section.id && item.kind !== "fact",
    );
    const locked = ctx.texts.some(
      (text) =>
        moving.some((item) => item.id === text.itemId) &&
        text.doc !== null &&
        documentLockedFieldIds(text.doc as GuideDocument).length > 0,
    );
    if (locked) {
      throw new ApiProblem(422, "not_shareable", undefined, {
        details: { reason: "locked_field" },
      });
    }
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
    const houses = await this.tx
      .select({ guideId: guide.id, propertyId: property.id })
      .from(guide)
      .innerJoin(property, eq(property.id, guide.propertyId))
      .where(and(eq(guide.workspaceId, workspaceId), eq(property.status, "active")));
    const requested = [...body.propertyIds, propertyId];
    if (requested.some((id) => !houses.some((house) => house.propertyId === id))) {
      throw new ApiProblem(404, "not_found");
    }
    // «Todas las casas, también las nuevas» reaches every house, whatever was ticked (032b audit).
    const chosen = new Set(
      body.allProperties ? houses.map((house) => house.propertyId) : requested,
    );
    await this.bump(caller, section.id, body.revision);
    const [{ position } = { position: 0 }] = await this.tx
      .select({ position: sql<number>`coalesce(max(${sharedBlock.position}) + 1, 0)::int` })
      .from(sharedBlock)
      .where(
        and(eq(sharedBlock.workspaceId, workspaceId), eq(sharedBlock.sectionKind, section.kind)),
      );
    const mainLanguage = ctx.property.guideLanguages[0] ?? "es";
    const [block] = await this.tx
      .insert(sharedBlock)
      .values({
        workspaceId,
        sectionKind: section.kind,
        // Standard blocks carry no title of their own: the block takes the guests' name for it.
        name: (SECTION_TITLES[mainLanguage][section.kind] ?? section.kind).slice(0, 120),
        position,
        allProperties: body.allProperties,
        createdBy: caller.userId,
      })
      .returning({ id: sharedBlock.id });
    if (moving.length > 0) {
      const ids = moving.map((item) => item.id);
      await this.tx
        .update(guideItem)
        .set({ sectionId: null, sharedBlockId: block!.id })
        .where(inArray(guideItem.id, ids));
      // A shared block is written in both languages; a missing one is translated (research R14).
      const missing = BLOCK_LANGUAGES.filter((language) =>
        moving.some(
          (item) =>
            !ctx.texts.some((text) => text.itemId === item.id && text.language === language),
        ),
      );
      for (const language of missing) {
        await this.tx
          .insert(guideItemText)
          .values(
            moving.map((item) => ({
              itemId: item.id,
              language,
              workspaceId,
              doc: null,
              origin: "machine" as const,
              state: "stale" as const,
            })),
          )
          .onConflictDoNothing();
        await this.jobs.send(
          JOB_QUEUES.guideTranslate,
          { workspaceId, sharedBlockId: block!.id, language } satisfies GuideTranslateJob,
          {
            startAfter: TRANSLATE_DEBOUNCE_SECONDS,
            singletonKey: `${block!.id}:${language}`,
            retryLimit: 3,
            retryBackoff: true,
          },
        );
      }
    }
    const others = houses.filter((house) => !chosen.has(house.propertyId));
    if (others.length > 0) {
      await this.tx.insert(guideSharedLink).values(
        others.map((house) => ({
          guideId: house.guideId,
          sharedBlockId: block!.id,
          workspaceId,
          mode: "exclude" as const,
          createdBy: caller.userId,
        })),
      );
    }
    await this.securityLog.record({
      type: "shared_block.shared",
      outcome: "success",
      actorUserId: caller.userId,
      workspaceId,
      targetType: "shared_block",
      targetId: block!.id,
      metadata: {
        sharedBlockId: block!.id,
        sectionKind: section.kind,
        houses: chosen.size,
        allProperties: body.allProperties,
      },
    });
    return this.finish(workspaceId, propertyId, section.id);
  }

  /** The section a published shared block belongs to in this guide, or 404. */
  private blockTarget(ctx: GuideContext, blockId: string) {
    const block = ctx.sharedBlocks.find((candidate) => candidate.blockId === blockId);
    const section = block
      ? ctx.sections.find((candidate) => candidate.kind === block.sectionKind)
      : undefined;
    if (!block || !section) throw new ApiProblem(404, "not_found");
    return { block, section };
  }

  private async deleteCopies(ctx: GuideContext, blockId: string): Promise<void> {
    const sectionIds = ctx.sections.map((section) => section.id);
    if (sectionIds.length === 0) return;
    await this.tx
      .delete(guideItem)
      .where(
        and(eq(guideItem.copiedFromBlockId, blockId), inArray(guideItem.sectionId, sectionIds)),
      );
  }

  /**
   * "Override for this property" (FR-059, research R14): the block's published items become the
   * property's own reviewed copies, labeled "Copied from …", and the revision copied is kept for
   * "The shared version changed" (FR-061).
   */
  async overrideBlock(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    blockId: string,
  ): Promise<SectionWriteResult> {
    const ctx = await this.views.load(workspaceId, propertyId);
    const { block, section } = this.blockTarget(ctx, blockId);
    await this.deleteCopies(ctx, blockId);
    await this.bump(caller, section.id, section.revision);
    const start =
      Math.max(
        -1,
        ...ctx.items.filter((item) => item.sectionId === section.id).map((item) => item.position),
      ) + 1;
    const now = new Date();
    for (const [index, copy] of block.items.entries()) {
      const [row] = await this.tx
        .insert(guideItem)
        .values({
          workspaceId,
          sectionId: section.id,
          kind: copy.kind,
          position: start + index,
          source: "copy",
          sourceDetail: (ctx.blockNames[blockId] ?? "").slice(0, 120) || null,
          reviewedAt: now,
          reviewedBy: caller.userId,
          sourceLanguage: copy.sourceLanguage,
          mediaId: copy.mediaId ?? null,
          recommendation: copy.recommendation ?? null,
          copiedFromBlockId: blockId,
          updatedBy: caller.userId,
        })
        .returning({ id: guideItem.id });
      const sourceDoc = copy.texts[copy.sourceLanguage];
      for (const [language, doc] of Object.entries(copy.texts) as [Language, SegDocument][]) {
        const isSource = language === copy.sourceLanguage;
        await this.tx.insert(guideItemText).values({
          itemId: row!.id,
          language,
          workspaceId,
          doc,
          textLength: documentTextLength(doc as GuideDocument),
          origin: isSource ? "source" : "machine",
          state: "current",
          sourceHash: !isSource && sourceDoc ? textHash(JSON.stringify(sourceDoc)) : null,
        });
      }
    }
    await this.tx
      .insert(guideSharedLink)
      .values({
        guideId: ctx.guide.id,
        sharedBlockId: blockId,
        workspaceId,
        mode: "override",
        basedOnRevision: block.revision,
        createdBy: caller.userId,
      })
      .onConflictDoUpdate({
        target: [guideSharedLink.guideId, guideSharedLink.sharedBlockId],
        set: { mode: "override", basedOnRevision: block.revision },
      });
    return this.finish(workspaceId, propertyId, section.id);
  }

  /** Checks and increments a section's revision in one statement (FR-012, research R17). */
  private async bump(
    caller: Caller,
    sectionId: string,
    expected: number,
    changes: Partial<typeof guideSection.$inferInsert> = {},
  ): Promise<void> {
    const rows = await this.tx
      .update(guideSection)
      .set({ ...changes, revision: sql`${guideSection.revision} + 1`, updatedBy: caller.userId })
      .where(and(eq(guideSection.id, sectionId), eq(guideSection.revision, expected)))
      .returning({ id: guideSection.id });
    if (rows.length === 0) {
      const [current] = await this.tx
        .select({ revision: guideSection.revision })
        .from(guideSection)
        .where(eq(guideSection.id, sectionId))
        .limit(1);
      throw new ApiProblem(409, "section_changed", undefined, {
        details: { revision: current?.revision ?? null },
      });
    }
  }

  /**
   * Stores statuses and scores (FR-013, FR-031), and, after a draft change, flags unpublished
   * changes (FR-053): spec 032c R8, only while the draft differs from what guests read, so an
   * edit undone by hand (a block moved back, a text restored) clears it.
   */
  async recompute(
    ctx: GuideContext,
    { draftChanged }: { draftChanged: boolean } = { draftChanged: true },
  ): Promise<{ completeness: number; hasUnpublishedChanges: boolean }> {
    const completeness = this.views.completeness(ctx);
    for (const section of ctx.sections) {
      const score =
        section.kind === "custom" || section.hidden
          ? null
          : (completeness.sections[section.kind]?.score ?? null);
      const status = this.views.statusOf(ctx, section.id);
      if (section.status !== status || section.completeness !== score) {
        await this.tx
          .update(guideSection)
          .set({ status, completeness: score })
          .where(eq(guideSection.id, section.id));
      }
    }
    const hasUnpublishedChanges = draftChanged
      ? await this.differsFromPublished(ctx)
      : ctx.guide.hasUnpublishedChanges;
    if (
      ctx.guide.completeness !== completeness.guide ||
      ctx.guide.hasUnpublishedChanges !== hasUnpublishedChanges
    ) {
      await this.tx
        .update(guide)
        .set({ completeness: completeness.guide, hasUnpublishedChanges })
        .where(eq(guide.id, ctx.guide.id));
    }
    return { completeness: completeness.guide, hasUnpublishedChanges };
  }

  /**
   * Whether publishing now would change what guests read. A guide taken offline has no published
   * version and keeps today's rule: any change after a publish counts.
   */
  private async differsFromPublished(ctx: GuideContext): Promise<boolean> {
    if (!ctx.guide.publishedVersionId) return ctx.guide.status !== "draft";
    const [published] = await this.tx
      .select({ snapshot: guideVersion.snapshot })
      .from(guideVersion)
      .where(eq(guideVersion.id, ctx.guide.publishedVersionId))
      .limit(1);
    return !published || hashOf(draftSnapshot(ctx)) !== hashOf(published.snapshot);
  }

  private async finish(
    workspaceId: string,
    propertyId: string,
    sectionId: string,
    itemId?: string,
    warnings: CodeWarning[] = [],
  ): Promise<SectionWriteResult> {
    const ctx = await this.views.load(workspaceId, propertyId);
    const summary = await this.recompute(ctx);
    const after = await this.views.load(workspaceId, propertyId);
    const completeness = this.views.completeness(after);
    const section = after.sections.find((candidate) => candidate.id === sectionId)!;
    const sectionView = await this.views.sectionView(after, section, completeness);
    const item = itemId
      ? sectionView.items.find((candidate) => candidate.id === itemId)
      : undefined;
    return { section: sectionView, guide: summary, warnings, ...(item ? { item } : {}) };
  }
}
