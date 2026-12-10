import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq } from "drizzle-orm";
import type { ProviderInvoicePhotoBody, ProviderInvoiceUpload } from "@guidesk/contracts";
import { invoicePhoto } from "@guidesk/db";
import {
  INVOICE_UPLOAD_MAX_BYTES,
  invoiceUploadKey,
  isRegistrableResult,
  JOB_QUEUES,
  type InvoicePhotoProcessJob,
} from "@guidesk/domain";
import type { DbHandle } from "@guidesk/db";
import type { ObjectStoragePort } from "@guidesk/integrations";
import { ApiProblem } from "../common/problem.js";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { JobQueueService } from "../jobs/job-queue.service.js";
import { OBJECT_STORAGE } from "../uploads/storage.provider.js";
import { UploadsService } from "../uploads/uploads.service.js";
import type { ProviderCaller } from "./caller.js";
import { ProviderLimitsService } from "./limits.service.js";
import { ProviderValidationsService } from "./validations.service.js";

type PhotoRow = typeof invoicePhoto.$inferSelect;

/**
 * Invoice photos (spec 029 research R8, FR-023): a row bound to one validation and a presigned
 * POST to `uploads/{business}/{photo}`, JPEG or WebP, at most 1 MB, valid 10 minutes. The purchase
 * hands the photo to the worker, which scans it and keeps one cleaned WebP in the media bucket.
 */
@Injectable()
export class ProviderInvoicePhotosService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly validations: ProviderValidationsService,
    private readonly limits: ProviderLimitsService,
    private readonly uploads: UploadsService,
    private readonly jobs: JobQueueService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStoragePort,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /**
   * A link for a valid validation of this business. Its age is left to the purchase, which judges
   * a kept purchase by its device time (FR-015): a queue sent 25 hours after the validation asks
   * for a new link on each send, and a correction within 30 minutes may bring a new photo.
   */
  async create(
    caller: ProviderCaller,
    body: ProviderInvoicePhotoBody,
  ): Promise<ProviderInvoiceUpload> {
    await this.limits.consumeWrite(caller, "photo");
    const validation = await this.validations.load(caller.businessId, body.validationId);
    if (!isRegistrableResult(validation.result)) {
      throw new ApiProblem(409, "validation_not_valid");
    }
    const id = randomUUID();
    const uploadKey = invoiceUploadKey(caller.businessId, id);
    await this.tx.insert(invoicePhoto).values({
      id,
      businessId: caller.businessId,
      validationId: body.validationId,
      businessAccessId: caller.accessId,
      declaredType: body.contentType,
      declaredSize: body.size,
      uploadKey,
    });
    const post = await this.uploads.createKeyedUpload(uploadKey, {
      contentType: body.contentType,
      size: body.size,
      maxBytes: INVOICE_UPLOAD_MAX_BYTES,
    });
    return {
      photoId: id,
      upload: { url: post.url, fields: post.fields, expiresAt: post.expiresAt.toISOString() },
    };
  }

  /**
   * The photo a purchase names: the same business and validation, not rejected, and uploaded
   * when it still waits for its file (422 otherwise, contracts/provider-api.md).
   */
  async usable(caller: ProviderCaller, photoId: string, validationId: string): Promise<PhotoRow> {
    const [row] = await this.tx
      .select()
      .from(invoicePhoto)
      .where(and(eq(invoicePhoto.id, photoId), eq(invoicePhoto.businessId, caller.businessId)))
      .limit(1);
    const refuse = (reason: string) =>
      new ApiProblem(422, "validation_failed", undefined, { fields: { photoId: [reason] } });
    if (!row || row.validationId !== validationId) throw refuse("not_this_validation");
    if (row.status === "rejected") throw refuse("rejected");
    if (row.status === "uploading" && !(await this.storage.exists(row.uploadKey))) {
      throw refuse("not_uploaded");
    }
    return row;
  }

  /**
   * After the purchase commits: the photo goes to `processing` (the business may not change a
   * photo's status, so the system handle does it) and the worker gets it, once.
   */
  process(photo: PhotoRow): void {
    if (photo.status !== "uploading") return;
    this.requestDb.afterCommit(async () => {
      const changed = await this.handle.db
        .update(invoicePhoto)
        .set({ status: "processing" })
        .where(and(eq(invoicePhoto.id, photo.id), eq(invoicePhoto.status, "uploading")))
        .returning({ id: invoicePhoto.id });
      if (changed.length === 0) return;
      await this.jobs.send(
        JOB_QUEUES.invoicePhotoProcess,
        { photoId: photo.id } satisfies InvoicePhotoProcessJob,
        // The malware scan takes up to 2 minutes (feature 003 research R9): retries wait for it.
        {
          singletonKey: photo.id,
          retryLimit: 8,
          retryDelay: 10,
          retryBackoff: true,
          expireInSeconds: 300,
        },
      );
    });
  }
}
