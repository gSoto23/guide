import { Inject, Injectable } from "@nestjs/common";
import { printHouseAddress } from "@guidesk/domain/cr-divisions";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type {
  GuideView,
  ItemText,
  ItemView,
  LockedFieldView,
  MediaView,
  Recommendation,
  SectionView,
} from "@guidesk/contracts";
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
  restrictedValuePublic,
  sharedBlock,
  aiHelpThisMonth,
  blockSnapshotItems,
  publishedBlockDiffers,
  type Transaction,
} from "@guidesk/db";
import {
  can,
  computeCompleteness,
  docPlainText,
  inheritedBlocks,
  mainLanguage,
  sectionStatus,
  snapshotLockedFieldIds,
  type CompletenessResult,
  type CoverageSection,
  type GuideLanguage,
  type GuideSnapshot,
  type WorkspaceActor,
  type SegDocument,
  type SharedBlockSnapshot,
  type SharedLinkMode,
} from "@guidesk/domain";
import type { MediaStoragePort } from "@guidesk/integrations";
import { RequestDb } from "../database/request-db.js";
import { CrossTenantService } from "../tenancy/cross-tenant.js";
import { MEDIA_STORAGE } from "../uploads/media.provider.js";
import { draftSnapshot } from "./snapshot-hash.js";

export interface Caller {
  userId: string;
  /** A member, or Guidesk support on the routes open to it (spec 046). */
  role: WorkspaceActor;
}

type GuideRow = typeof guide.$inferSelect;
type SectionRow = typeof guideSection.$inferSelect;
type ItemRow = typeof guideItem.$inferSelect;
type TextRow = typeof guideItemText.$inferSelect;
type MediaRow = typeof mediaObject.$inferSelect;

/** Everything a guide screen or a write needs, loaded once inside the request's transaction. */
export interface GuideContext {
  workspaceId: string;
  property: {
    id: string;
    name: string;
    setupReady: boolean;
    guideLanguages: GuideLanguage[];
    checkInTime: string | null;
    checkoutTime: string | null;
    maxGuests: number | null;
    address: string | null;
    /** Spec 044 FR-B01: the house's Wi-Fi network, which covers the network topic. */
    wifiNetwork: string | null;
  };
  /**
   * Spec 044 FR-B08: the protected fields a guest with a stay link can reach: the ones the
   * published guide names and the ones the house's slots hold.
   */
  guestFieldIds: ReadonlySet<string>;
  guide: GuideRow;
  sections: SectionRow[];
  items: ItemRow[];
  texts: TextRow[];
  media: MediaRow[];
  lockedFields: (typeof restrictedValuePublic.$inferSelect)[];
  marks: Record<string, "covered" | "not_applicable">;
  /**
   * Spec 032b R4: every shared block of the workspace as its draft stands (reviewed items), which
   * the guide's draft, completeness and publish use; publishing a guide publishes these drafts.
   */
  sharedBlocks: SharedBlockSnapshot[];
  /** The shared blocks' rows and their draft items, which the builder edits in place. */
  blocks: BlockState[];
  blockItems: ItemRow[];
  links: Record<string, SharedLinkMode>;
  /** Names of the shared blocks. */
  blockNames: Record<string, string>;
  publishedVersion: number | null;
}

export interface BlockState {
  id: string;
  name: string;
  sectionKind: SharedBlockSnapshot["sectionKind"];
  position: number;
  revision: number;
  status: "draft" | "published";
  hasUnpublishedChanges: boolean;
  /** What went live at the block's last publish (research R14). */
  publishedSnapshot: unknown;
}

/** The shared blocks this guide shows: one of its sections' kind, and neither copied nor left out. */
function blocksInUse(ctx: GuideContext): BlockState[] {
  const kinds = new Set(ctx.sections.map((section) => section.kind));
  return ctx.blocks.filter((block) => kinds.has(block.sectionKind) && !ctx.links[block.id]);
}

/**
 * The shared blocks in use whose draft is not live yet: publishing the guide publishes them. It
 * compares the drafts, not the stored flag, which a translation that lands later leaves as it was
 * (032c staging Day 2).
 */
export function unpublishedBlocks(ctx: GuideContext): BlockState[] {
  return blocksInUse(ctx).filter((block) => blockDiffers(ctx, block));
}

/** Whether a shared block's draft differs from what went live, or it was never published. */
export function blockDiffers(ctx: GuideContext, block: BlockState): boolean {
  if (block.status !== "published") return true;
  const items = ctx.sharedBlocks.find((entry) => entry.blockId === block.id)?.items ?? [];
  return publishedBlockDiffers(items, block.publishedSnapshot);
}

const MEDIA_TYPES: Record<string, string> = {
  image: "image/webp",
  video: "video/mp4",
  document: "application/pdf",
};

function hhmm(time: string | null): string | null {
  return time ? time.slice(0, 5) : null;
}

/**
 * Loads and shapes guides (feature 003 contract "Guide and sections"): the read model the portal
 * shows, the completeness score (FR-030), section statuses (FR-013), and locked fields without
 * their values (FR-016, FR-063).
 */
@Injectable()
export class GuideViewService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly crossTenant: CrossTenantService,
    @Inject(MEDIA_STORAGE) private readonly media: MediaStoragePort,
  ) {}

  /** Loads a property's guide; `404` for removed properties and other workspaces. */
  async load(workspaceId: string, propertyId: string): Promise<GuideContext> {
    const tx = this.requestDb.current();
    const [prop] = await tx
      .select({
        id: property.id,
        name: property.name,
        setupStatus: property.setupStatus,
        guideLanguages: property.guideLanguages,
        checkInTime: property.checkInTime,
        checkoutTime: property.checkoutTime,
        maxGuests: property.maxGuests,
        addressLine1: property.addressLine1,
        addressUnit: property.addressUnit,
        city: property.city,
        region: property.region,
        postalCode: property.postalCode,
        districtCode: property.districtCode,
        wifiNetwork: property.wifiNetwork,
        gateCodeFieldId: property.gateCodeFieldId,
        lockboxCodeFieldId: property.lockboxCodeFieldId,
        wifiPasswordFieldId: property.wifiPasswordFieldId,
      })
      .from(property)
      .where(
        and(
          eq(property.id, propertyId),
          eq(property.workspaceId, workspaceId),
          eq(property.status, "active"),
        ),
      )
      .limit(1);
    if (!prop)
      throw await this.crossTenant.notFoundInRequest(tx, workspaceId, "property", propertyId);
    const [row] = await tx.select().from(guide).where(eq(guide.propertyId, propertyId)).limit(1);
    if (!row)
      throw await this.crossTenant.notFoundInRequest(tx, workspaceId, "property", propertyId);
    return this.loadRest(tx, workspaceId, prop, row);
  }

  private async loadRest(
    tx: Transaction,
    workspaceId: string,
    prop: {
      id: string;
      name: string;
      setupStatus: string;
      guideLanguages: GuideLanguage[];
      checkInTime: string | null;
      checkoutTime: string | null;
      maxGuests: number | null;
      addressLine1: string | null;
      addressUnit: string | null;
      city: string | null;
      wifiNetwork: string | null;
      gateCodeFieldId: string | null;
      lockboxCodeFieldId: string | null;
      wifiPasswordFieldId: string | null;
    },
    row: GuideRow,
  ): Promise<GuideContext> {
    const sections = await tx
      .select()
      .from(guideSection)
      .where(eq(guideSection.guideId, row.id))
      .orderBy(asc(guideSection.position));
    const sectionIds = sections.map((section) => section.id);
    const items = sectionIds.length
      ? await tx
          .select()
          .from(guideItem)
          .where(inArray(guideItem.sectionId, sectionIds))
          .orderBy(asc(guideItem.position))
      : [];
    const blockRows = await tx
      .select({
        id: sharedBlock.id,
        name: sharedBlock.name,
        sectionKind: sharedBlock.sectionKind,
        position: sharedBlock.position,
        revision: sharedBlock.revision,
        status: sharedBlock.status,
        hasUnpublishedChanges: sharedBlock.hasUnpublishedChanges,
        publishedSnapshot: sharedBlock.publishedSnapshot,
      })
      .from(sharedBlock)
      .where(eq(sharedBlock.workspaceId, workspaceId))
      .orderBy(asc(sharedBlock.sectionKind), asc(sharedBlock.position));
    const blockItems = blockRows.length
      ? await tx
          .select()
          .from(guideItem)
          .where(
            inArray(
              guideItem.sharedBlockId,
              blockRows.map((block) => block.id),
            ),
          )
          .orderBy(asc(guideItem.position))
      : [];
    const itemIds = [...items, ...blockItems].map((item) => item.id);
    const texts = itemIds.length
      ? await tx.select().from(guideItemText).where(inArray(guideItemText.itemId, itemIds))
      : [];
    const mediaIds = [
      ...items.map((item) => item.mediaId),
      ...blockItems.map((item) => item.mediaId),
      ...sections.map((section) => section.coverMediaId),
    ].filter((id): id is string => !!id);
    const media = mediaIds.length
      ? await tx.select().from(mediaObject).where(inArray(mediaObject.id, mediaIds))
      : [];
    const lockedFields = await tx
      .select()
      .from(restrictedValuePublic)
      .where(eq(restrictedValuePublic.propertyId, prop.id))
      .orderBy(asc(restrictedValuePublic.createdAt));
    const markRows = await tx
      .select({ topicId: guideTopicMark.topicId, mark: guideTopicMark.mark })
      .from(guideTopicMark)
      .where(eq(guideTopicMark.guideId, row.id));
    const linkRows = await tx
      .select({
        blockId: guideSharedLink.sharedBlockId,
        mode: guideSharedLink.mode,
      })
      .from(guideSharedLink)
      .where(eq(guideSharedLink.guideId, row.id));
    let publishedVersion: number | null = null;
    const guestFieldIds = new Set<string>(
      [prop.gateCodeFieldId, prop.lockboxCodeFieldId, prop.wifiPasswordFieldId].filter(
        (id): id is string => id !== null,
      ),
    );
    if (row.publishedVersionId) {
      const [version] = await tx
        .select({ number: guideVersion.number, snapshot: guideVersion.snapshot })
        .from(guideVersion)
        .where(eq(guideVersion.id, row.publishedVersionId))
        .limit(1);
      publishedVersion = version?.number ?? null;
      if (version) {
        for (const id of snapshotLockedFieldIds(version.snapshot as GuideSnapshot)) {
          guestFieldIds.add(id);
        }
      }
    }
    const address = printHouseAddress(prop)?.copyLine;
    return {
      workspaceId,
      property: {
        id: prop.id,
        name: prop.name,
        setupReady: prop.setupStatus === "ready",
        guideLanguages: prop.guideLanguages,
        checkInTime: hhmm(prop.checkInTime),
        checkoutTime: hhmm(prop.checkoutTime),
        maxGuests: prop.maxGuests,
        address: address || null,
        wifiNetwork: prop.wifiNetwork,
      },
      guestFieldIds,
      guide: row,
      sections,
      items,
      texts,
      media,
      lockedFields,
      marks: Object.fromEntries(markRows.map((mark) => [mark.topicId, mark.mark])),
      sharedBlocks: blockRows.map((block) => {
        const own = blockItems.filter((item) => item.sharedBlockId === block.id);
        return {
          blockId: block.id,
          sectionKind: block.sectionKind,
          position: block.position,
          revision: block.revision,
          items: blockSnapshotItems(
            own,
            texts.filter((text) => own.some((item) => item.id === text.itemId)),
          ),
        };
      }),
      blocks: blockRows,
      blockItems,
      links: Object.fromEntries(linkRows.map((link) => [link.blockId, link.mode])),
      blockNames: Object.fromEntries(blockRows.map((block) => [block.id, block.name])),
      publishedVersion,
    };
  }

  /**
   * A guide's completeness now. The stored score is refreshed by the guide's own edits, so it lags
   * when a shared block or the house's facts change.
   */
  async liveCompleteness(workspaceId: string, propertyId: string): Promise<number> {
    return this.completeness(await this.load(workspaceId, propertyId)).guide;
  }

  /** The completeness of a loaded guide (FR-030), with inherited shared blocks (FR-062). */
  completeness(ctx: GuideContext): CompletenessResult {
    const textsOf = (itemId: string) =>
      ctx.texts
        .filter((text) => text.itemId === itemId && text.doc)
        .map((text) => docPlainText(text.doc as SegDocument));
    const coverage: CoverageSection[] = ctx.sections.map((section) => {
      const own = ctx.items
        .filter((item) => item.sectionId === section.id)
        .map((item) => ({
          kind: item.kind,
          texts: [...textsOf(item.id), item.recommendation?.name ?? ""].filter(Boolean),
          topics: item.topics,
          personalTip: item.recommendation?.personalTip === true,
        }));
      const inherited = inheritedBlocks(section.kind, ctx.sharedBlocks, ctx.links).flatMap(
        (block) =>
          block.items.map((item) => ({
            kind: item.kind,
            texts: Object.values(item.texts).map((doc) => docPlainText(doc)),
            topics: [],
            personalTip: item.recommendation?.personalTip === true,
          })),
      );
      return { kind: section.kind, hidden: section.hidden, items: [...own, ...inherited] };
    });
    return computeCompleteness({
      sections: coverage,
      setLockedFieldKinds: ctx.lockedFields
        .filter((field) => field.isSet)
        .map((field) => field.kind),
      facts: {
        check_in_time: ctx.property.checkInTime !== null,
        checkout_time: ctx.property.checkoutTime !== null,
        max_guests: ctx.property.maxGuests !== null,
        address: ctx.property.address !== null,
      },
      house: { wifi_network: Boolean(ctx.property.wifiNetwork) },
      marks: ctx.marks,
    });
  }

  /** A section's status from its own items and their translations (FR-013). */
  statusOf(ctx: GuideContext, sectionId: string) {
    return sectionStatus(
      ctx.items
        .filter((item) => item.sectionId === sectionId)
        .map((item) => ({
          kind: item.kind,
          reviewed: item.reviewedAt !== null,
          hasOutOfDateTranslation: ctx.texts.some(
            (text) => text.itemId === item.id && text.state === "out_of_date",
          ),
        })),
    );
  }

  /** A media object as the portal sees it, with signed URLs when ready. */
  async mediaView(row: MediaRow): Promise<MediaView> {
    const urls: MediaView["urls"] = {};
    if (row.status === "ready") {
      for (const [name, variant] of Object.entries(row.variants)) {
        if (name === "large" || name === "small" || name === "original") {
          const type = (variant as { contentType?: string }).contentType ?? MEDIA_TYPES[row.kind]!;
          urls[name] = await this.media.signedUrl(variant.key, type);
        }
      }
    }
    return {
      id: row.id,
      kind: row.kind,
      status: row.status,
      rejectReason: row.rejectReason,
      width: row.width,
      height: row.height,
      durationMs: row.durationMs,
      videoCodec: row.videoCodec,
      bytes: row.status === "ready" ? row.bytes : null,
      urls,
    };
  }

  private textsOf(ctx: Pick<GuideContext, "texts">, itemId: string): ItemView["texts"] {
    const texts: ItemView["texts"] = {};
    for (const text of ctx.texts.filter((candidate) => candidate.itemId === itemId)) {
      texts[text.language] = {
        doc: (text.doc as ItemText["doc"]) ?? null,
        origin: text.origin,
        state: text.state,
        pendingReason: text.pendingReason,
      };
    }
    return texts;
  }

  /** An item as the portal sees it; shared blocks pass their own texts and media. */
  async itemView(ctx: Pick<GuideContext, "texts" | "media">, item: ItemRow): Promise<ItemView> {
    const media = item.mediaId ? ctx.media.find((row) => row.id === item.mediaId) : undefined;
    return {
      id: item.id,
      kind: item.kind,
      position: item.position,
      source: item.source,
      sourceDetail: item.sourceDetail,
      reviewed: item.reviewedAt !== null,
      sourceLanguage: item.sourceLanguage,
      topics: item.topics,
      factKey: item.factKey,
      media: media ? await this.mediaView(media) : null,
      recommendation: (item.recommendation as Recommendation | null) ?? null,
      texts: this.textsOf(ctx, item.id),
      sharedBlockId: item.sharedBlockId,
    };
  }

  async sectionView(
    ctx: GuideContext,
    section: SectionRow,
    completeness: CompletenessResult,
  ): Promise<SectionView> {
    const own = await Promise.all(
      ctx.items
        .filter((item) => item.sectionId === section.id)
        .map((item) => this.itemView(ctx, item)),
    );
    // Spec 032b R4: a shared block's draft items, edited here as in every house that shows it.
    const blockIds = new Set(
      blocksInUse(ctx)
        .filter((block) => block.sectionKind === section.kind)
        .map((block) => block.id),
    );
    const inherited = (
      await Promise.all(
        ctx.blockItems
          .filter((item) => item.sharedBlockId !== null && blockIds.has(item.sharedBlockId))
          .map((item) => this.itemView(ctx, item)),
      )
    ).map((item, index) => ({ ...item, position: own.length + index }));
    return {
      id: section.id,
      kind: section.kind,
      title: section.title ?? null,
      position: section.position,
      hidden: section.hidden,
      revision: section.revision,
      status: this.statusOf(ctx, section.id),
      completeness:
        section.kind === "custom" || section.hidden
          ? null
          : (completeness.sections[section.kind]?.score ?? null),
      cover: await this.coverView(ctx, section.coverMediaId),
      items: [...own, ...inherited],
    };
  }

  private async coverView(ctx: GuideContext, mediaId: string | null): Promise<MediaView | null> {
    const row = mediaId ? ctx.media.find((candidate) => candidate.id === mediaId) : undefined;
    return row ? this.mediaView(row) : null;
  }

  /**
   * Every shared block of the workspace, published or not, with how this guide uses it and how many
   * active houses show it (spec 032b R4: «Compartido · N casas»). One query.
   */
  private async sharedBlockViews(ctx: GuideContext): Promise<GuideView["sharedBlocks"]> {
    const tx = this.requestDb.current();
    const rows = await tx
      .select({
        id: sharedBlock.id,
        name: sharedBlock.name,
        sectionKind: sharedBlock.sectionKind,
        allProperties: sharedBlock.allProperties,
        published: sql<boolean>`${sharedBlock.publishedSnapshot} IS NOT NULL`,
        hasUnpublishedChanges: sharedBlock.hasUnpublishedChanges,
        revision: sharedBlock.revision,
        // Qualified by hand: inside a subquery drizzle leaves the outer columns unqualified.
        houses: sql<number>`(
          SELECT count(*)::int FROM guide g JOIN property p ON p.id = g.property_id
           WHERE g.workspace_id = shared_block.workspace_id AND p.status = 'active'
             AND NOT EXISTS (SELECT 1 FROM guide_shared_link l
                              WHERE l.guide_id = g.id AND l.shared_block_id = shared_block.id))`,
      })
      .from(sharedBlock)
      .where(eq(sharedBlock.workspaceId, ctx.workspaceId))
      .orderBy(asc(sharedBlock.sectionKind), asc(sharedBlock.position));
    return rows.map((row) => ({
      ...row,
      houses: Number(row.houses),
      mode: ctx.links[row.id] ?? "inherit",
    }));
  }

  private lockedFieldViews(ctx: GuideContext, caller: Caller): LockedFieldView[] {
    // Support edits the guide too (spec 046): it gets the editor's view, which holds no values.
    const manager = can(caller.role, "properties.manage");
    const drafted = manager ? new Set(snapshotLockedFieldIds(draftSnapshot(ctx))) : new Set();
    return ctx.lockedFields.map((field) =>
      manager
        ? {
            id: field.id,
            kind: field.kind,
            label: field.label,
            sectionKind: field.sectionKind,
            isSet: field.isSet,
            isPublic: field.isPublic,
            source: field.source,
            valueSetAt: field.valueSetAt?.toISOString() ?? null,
            updatedBy: field.updatedBy,
            guestsSee: ctx.guestFieldIds.has(field.id),
            draftNames: drafted.has(field.id),
          }
        : { id: field.id, kind: field.kind, label: field.label, locked: true as const },
    );
  }

  private async aiHelp(propertyId: string): Promise<GuideView["aiHelp"]> {
    const usage = await aiHelpThisMonth(this.requestDb.current(), propertyId);
    return { used: usage.used, cap: usage.cap, renewsAt: usage.renewsAt.toISOString() };
  }

  async view(ctx: GuideContext, caller: Caller): Promise<GuideView> {
    const completeness = this.completeness(ctx);
    const sections = await Promise.all(
      ctx.sections.map((section) => this.sectionView(ctx, section, completeness)),
    );
    return {
      id: ctx.guide.id,
      propertyId: ctx.property.id,
      propertyName: ctx.property.name,
      status: ctx.guide.status,
      hasUnpublishedChanges: ctx.guide.hasUnpublishedChanges || unpublishedBlocks(ctx).length > 0,
      publishedVersion: ctx.publishedVersion,
      draftState: ctx.guide.draftState,
      completeness: completeness.guide,
      languages: ctx.property.guideLanguages,
      mainLanguage: mainLanguage(ctx.property.guideLanguages),
      setupReady: ctx.property.setupReady,
      facts: {
        checkInTime: ctx.property.checkInTime,
        checkoutTime: ctx.property.checkoutTime,
        maxGuests: ctx.property.maxGuests,
        address: ctx.property.address,
      },
      sections,
      lockedFields: this.lockedFieldViews(ctx, caller),
      missingTopics: completeness.missing,
      topicMarks: ctx.marks,
      sharedBlocks: await this.sharedBlockViews(ctx),
      aiHelp: await this.aiHelp(ctx.property.id),
      canEdit: can(caller.role, "properties.manage"),
    };
  }
}
