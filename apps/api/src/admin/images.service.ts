import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { BusinessPhoto, NetworkImageUpload, NetworkImageView } from "@guidesk/contracts";
import { business, networkImage } from "@guidesk/db";
import {
  JOB_QUEUES,
  MAX_BUSINESS_PHOTOS,
  networkMediaPrefix,
  networkUploadKey,
  type NetworkImageProcessJob,
} from "@guidesk/domain";
import type { MediaStoragePort } from "@guidesk/integrations";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { JobQueueService } from "../jobs/job-queue.service.js";
import { MEDIA_STORAGE } from "../uploads/media.provider.js";
import { UploadsService } from "../uploads/uploads.service.js";
import { AdminLogService } from "./admin-log.service.js";

type ImageRow = typeof networkImage.$inferSelect;

/**
 * Staff photos of businesses and souvenirs (spec 027 research R11): a presigned form to the
 * uploads bucket, then `network-image.process` checks and cleans the file into the media bucket.
 * No file bytes pass through the API; reads are signed URLs of the cleaned file.
 */
@Injectable()
export class NetworkImagesService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly uploads: UploadsService,
    private readonly jobs: JobQueueService,
    private readonly log: AdminLogService,
    @Inject(MEDIA_STORAGE) private readonly media: MediaStoragePort,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  async create(
    staffUserId: string,
    body: { businessId?: string; contentType: string; size: number },
  ): Promise<NetworkImageUpload> {
    const id = randomUUID();
    let position: number | null = null;
    if (body.businessId) {
      const [owner] = await this.tx
        .select({ id: business.id })
        .from(business)
        .where(eq(business.id, body.businessId))
        .for("update");
      if (!owner) throw new ApiProblem(404, "not_found");
      const taken = new Set(
        (
          await this.tx
            .select({ position: networkImage.position })
            .from(networkImage)
            .where(eq(networkImage.businessId, body.businessId))
        ).map((row) => row.position),
      );
      if (taken.size >= MAX_BUSINESS_PHOTOS) {
        throw new ApiProblem(409, "too_many_images", "A business has at most 6 photos.", {
          details: { limit: MAX_BUSINESS_PHOTOS },
        });
      }
      position = [...Array(MAX_BUSINESS_PHOTOS).keys()].find((slot) => !taken.has(slot)) ?? null;
    }
    const uploadKey = networkUploadKey(id);
    await this.tx.insert(networkImage).values({
      id,
      businessId: body.businessId ?? null,
      position,
      uploadKey,
      objectPrefix: networkMediaPrefix(id),
      declaredType: body.contentType as ImageRow["declaredType"],
      declaredSize: body.size,
      createdBy: staffUserId,
    });
    await this.log.record({
      staffUserId,
      action: "image.added",
      targetKind: "image",
      targetId: id,
      businessId: body.businessId ?? null,
      after: { businessId: body.businessId ?? null, position, contentType: body.contentType },
    });
    const { url, fields } = await this.uploads.createKeyedUpload(uploadKey, {
      contentType: body.contentType,
      size: body.size,
    });
    return { imageId: id, upload: { url, fields } };
  }

  /**
   * Hands the uploaded file to the worker. One conditional update, so two calls at once cannot
   * both queue a job; the job is sent after the commit, so the worker always finds the row in
   * `processing`. Part of adding the photo: `image.added` already recorded the staff action.
   */
  async complete(imageId: string): Promise<NetworkImageView> {
    const [row] = await this.tx
      .update(networkImage)
      .set({ status: "processing" })
      .where(and(eq(networkImage.id, imageId), eq(networkImage.status, "uploading")))
      .returning();
    if (!row) {
      await this.load(imageId);
      throw new ApiProblem(409, "conflict", "This photo was already sent.");
    }
    this.requestDb.afterCommit(() =>
      this.jobs.send(
        JOB_QUEUES.networkImageProcess,
        { imageId } satisfies NetworkImageProcessJob,
        // The malware scan can take up to 2 minutes (feature 003 research R9): retries wait for
        // it, then the job rejects the photo (worker IMAGE_SCAN_TIMEOUT_MS).
        {
          singletonKey: imageId,
          retryLimit: 8,
          retryDelay: 10,
          retryBackoff: true,
          expireInSeconds: 300,
        },
      ),
    );
    return this.viewOf(row);
  }

  async view(imageId: string): Promise<NetworkImageView> {
    return this.viewOf(await this.load(imageId));
  }

  async remove(staffUserId: string, imageId: string): Promise<void> {
    const row = await this.load(imageId);
    await this.tx.delete(networkImage).where(eq(networkImage.id, imageId));
    await this.log.record({
      staffUserId,
      action: "image.removed",
      targetKind: "image",
      targetId: imageId,
      businessId: row.businessId,
      before: { businessId: row.businessId, position: row.position, status: row.status },
    });
    // After the commit, so a rollback never leaves a row naming deleted files. A job still
    // processing finds no row when it finishes and deletes what it wrote (worker, review S-A4).
    if (row.status !== "uploading") {
      this.requestDb.afterCommit(() => this.media.deletePrefix(row.objectPrefix));
    }
  }

  /** A business's photos in order, with signed URLs for the ready ones. */
  async photosOf(businessId: string): Promise<BusinessPhoto[]> {
    const rows = await this.tx
      .select()
      .from(networkImage)
      .where(eq(networkImage.businessId, businessId))
      .orderBy(asc(networkImage.position));
    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        position: row.position ?? 0,
        status: row.status,
        url: await this.urlOf(row),
      })),
    );
  }

  /**
   * Gives the business's photos positions 0, 1, 2… in this order. Positions are cleared first,
   * because the unique index on (business, position) is checked row by row.
   */
  async reorder(businessId: string, order: readonly string[]): Promise<void> {
    await this.tx
      .update(networkImage)
      .set({ position: null })
      .where(eq(networkImage.businessId, businessId));
    if (order.length === 0) return;
    const rows = sql.join(
      order.map((id, position) => sql`(${id}::uuid, ${position}::integer)`),
      sql`, `,
    );
    await this.tx.execute(sql`
      UPDATE network_image i SET position = o.position
      FROM (VALUES ${rows}) AS o(id, position)
      WHERE i.id = o.id AND i.business_id = ${businessId}`);
  }

  /** How many ready photos each business has (for «Faltan datos»). */
  /**
   * Each business's ready photos: how many, and a small link to the first in its order, for the
   * list's thumbnail (spec 039, drawing 02).
   */
  async readyOf(
    businessIds: readonly string[],
  ): Promise<Map<string, { count: number; cover: string | null }>> {
    const ready = new Map<string, { count: number; cover: string | null }>();
    if (businessIds.length === 0) return ready;
    const rows = await this.tx
      .select()
      .from(networkImage)
      .where(
        and(inArray(networkImage.businessId, [...businessIds]), eq(networkImage.status, "ready")),
      )
      .orderBy(asc(networkImage.position), asc(networkImage.id));
    for (const row of rows) {
      if (!row.businessId) continue;
      const seen = ready.get(row.businessId);
      if (seen) seen.count += 1;
      else ready.set(row.businessId, { count: 1, cover: await this.urlOf(row, "small") });
    }
    return ready;
  }

  /** A signed URL for a ready image, or null. */
  async urlOf(row: Pick<ImageRow, "status" | "variants">, size: "large" | "small" = "large") {
    if (row.status !== "ready") return null;
    const variant = row.variants[size] ?? row.variants.large;
    return variant ? this.media.signedUrl(variant.key, variant.contentType ?? "image/webp") : null;
  }

  async load(imageId: string): Promise<ImageRow> {
    const [row] = await this.tx
      .select()
      .from(networkImage)
      .where(eq(networkImage.id, imageId))
      .limit(1);
    if (!row) throw new ApiProblem(404, "not_found");
    return row;
  }

  private async viewOf(row: ImageRow): Promise<NetworkImageView> {
    return {
      id: row.id,
      status: row.status,
      url: await this.urlOf(row),
      rejectReason: row.status === "rejected" ? row.rejectReason : null,
    };
  }
}
