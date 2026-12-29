import { Injectable } from "@nestjs/common";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type {
  ApplyListingBody,
  ListingContentItem,
  ListingContentKind,
  ListingContentList,
  UpdateListingContentBody,
} from "@guidesk/contracts";
import {
  extractionRequest,
  guide,
  guideItem,
  guideSection,
  listingContent,
  upsertListingContent,
} from "@guidesk/db";
import {
  containsRestrictedValue,
  JOB_QUEUES,
  type GuideDraftJob,
  type WorkspaceActor,
} from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { GuideLimitsService } from "../guides/guide-limits.service.js";
import { JobQueueService } from "../jobs/job-queue.service.js";
import { PropertiesService } from "../properties/properties.service.js";
import { CrossTenantService } from "../tenancy/cross-tenant.js";

interface Caller {
  userId: string;
  /** A member, or Guidesk support on the routes open to it (spec 046). */
  role: WorkspaceActor;
}

type Row = typeof listingContent.$inferSelect;

function toItem(row: Row): ListingContentItem {
  return {
    kind: row.kind,
    body: row.body,
    items: row.items,
    language: row.language,
    source: row.source,
    reviewState: row.reviewState,
    updatedAt: row.updatedAt.toISOString(),
  };
}

const ORDER: Record<ListingContentKind, number> = {
  title: 0,
  description: 1,
  house_rules: 2,
  amenities: 3,
};

/**
 * Listing content: the structured text each creation path brings in, labeled with its source
 * until the host edits or approves it (FR-018, T028).
 */
@Injectable()
export class ListingContentService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly properties: PropertiesService,
    private readonly limits: GuideLimitsService,
    private readonly jobs: JobQueueService,
    private readonly crossTenant: CrossTenantService,
  ) {}

  /**
   * «Leer el anuncio» in the builder (spec 032b R5, FR-019, FR-020): a finished extraction fills
   * this house's listing content, its input text is cleared, the guide's unreviewed listing items
   * give way, and the draft job places the new ones unreviewed. Reviewed content is never touched.
   * It spends one AI help; a refusal spends nothing.
   */
  async apply(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    body: ApplyListingBody,
  ): Promise<void> {
    await this.properties.load(caller, workspaceId, propertyId);
    const tx = this.requestDb.current();
    const [extraction] = await tx
      .select({
        id: extractionRequest.id,
        status: extractionRequest.status,
        propertyId: extractionRequest.propertyId,
        inputText: extractionRequest.inputText,
      })
      .from(extractionRequest)
      .where(
        and(
          eq(extractionRequest.id, body.extractionRequestId),
          eq(extractionRequest.workspaceId, workspaceId),
        ),
      )
      .limit(1);
    if (!extraction) {
      throw await this.crossTenant.notFound(
        caller.userId,
        workspaceId,
        "extraction_request",
        body.extractionRequestId,
      );
    }
    if (extraction.status !== "succeeded" || extraction.propertyId) {
      throw new ApiProblem(409, "conflict", "This extraction was already used.");
    }
    for (const [index, item] of body.contentItems.entries()) {
      if (containsRestrictedValue([item.body ?? "", ...(item.items ?? [])].join("\n"))) {
        throw new ApiProblem(
          422,
          "validation_failed",
          "This looks like a code. Add codes in the guide's locked fields instead.",
          { fields: { [`contentItems.${index}`]: ["restricted_value"] } },
        );
      }
    }
    // Claimed in one conditional update before the AI help is spent: of two applies at once, the
    // second finds the row taken and gets 409 (032b audit).
    const [claimed] = await tx
      .update(extractionRequest)
      .set({ propertyId, inputText: null, recognizedText: null, inputDeletedAt: new Date() })
      .where(
        and(
          eq(extractionRequest.id, extraction.id),
          eq(extractionRequest.status, "succeeded"),
          isNull(extractionRequest.propertyId),
        ),
      )
      .returning({ id: extractionRequest.id });
    if (!claimed) throw new ApiProblem(409, "conflict", "This extraction was already used.");
    await this.limits.consumeAiHelp(workspaceId, propertyId);
    const source = extraction.inputText ? "listing_text" : "screenshot";
    for (const item of body.contentItems) {
      await upsertListingContent(tx, {
        workspaceId,
        propertyId,
        kind: item.kind,
        body: item.body ?? null,
        items: item.items ?? null,
        language: item.language ?? null,
        source,
        extractionRequestId: extraction.id,
        editedBy: item.edited ? caller.userId : null,
      });
    }
    const [row] = await tx
      .select({ id: guide.id })
      .from(guide)
      .where(eq(guide.propertyId, propertyId))
      .limit(1);
    const sections = tx
      .select({ id: guideSection.id })
      .from(guideSection)
      .where(eq(guideSection.guideId, row!.id));
    await tx
      .delete(guideItem)
      .where(
        and(
          inArray(guideItem.sectionId, sections),
          eq(guideItem.source, "listing"),
          isNull(guideItem.reviewedAt),
        ),
      );
    await tx.update(guide).set({ draftState: "drafting" }).where(eq(guide.id, row!.id));
    await this.jobs.send(
      JOB_QUEUES.guideDraft,
      { guideId: row!.id, workspaceId } satisfies GuideDraftJob,
      { startAfter: 2, retryLimit: 3, retryBackoff: true, singletonKey: row!.id },
    );
  }

  async list(caller: Caller, workspaceId: string, propertyId: string): Promise<ListingContentList> {
    await this.properties.load(caller, workspaceId, propertyId);
    const rows = await this.requestDb
      .current()
      .select()
      .from(listingContent)
      .where(
        and(eq(listingContent.propertyId, propertyId), eq(listingContent.workspaceId, workspaceId)),
      );
    return { items: rows.map(toItem).sort((a, b) => ORDER[a.kind] - ORDER[b.kind]) };
  }

  /**
   * The host's edit. Text that looks like a code is refused: codes belong in the guide's locked
   * fields, never in listing content (FR-013).
   */
  async edit(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    kind: ListingContentKind,
    body: UpdateListingContentBody,
  ): Promise<ListingContentItem> {
    await this.properties.load(caller, workspaceId, propertyId);
    const text = [body.body ?? "", ...(body.items ?? [])].join("\n");
    if (containsRestrictedValue(text)) {
      throw new ApiProblem(
        422,
        "validation_failed",
        "This looks like a code. Add codes in the guide's locked fields instead.",
        { fields: { [body.body != null ? "body" : "items"]: ["restricted_value"] } },
      );
    }
    const [row] = await this.requestDb
      .current()
      .update(listingContent)
      .set({
        ...(body.body !== undefined ? { body: body.body } : {}),
        ...(body.items !== undefined ? { items: body.items } : {}),
        reviewState: "edited",
        reviewedBy: caller.userId,
        reviewedAt: new Date(),
      })
      .where(and(eq(listingContent.propertyId, propertyId), eq(listingContent.kind, kind)))
      .returning();
    if (!row) throw new ApiProblem(404, "not_found");
    return toItem(row);
  }

  async approve(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    kind: ListingContentKind,
  ): Promise<ListingContentItem> {
    await this.properties.load(caller, workspaceId, propertyId);
    const [row] = await this.requestDb
      .current()
      .update(listingContent)
      .set({ reviewState: "approved", reviewedBy: caller.userId, reviewedAt: new Date() })
      .where(and(eq(listingContent.propertyId, propertyId), eq(listingContent.kind, kind)))
      .returning();
    if (!row) throw new ApiProblem(404, "not_found");
    return toItem(row);
  }
}
