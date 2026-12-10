import { and, eq } from "drizzle-orm";
import { invoicePhoto, type Database } from "@guidesk/db";
import { invoiceMediaPrefix, JOB_QUEUES, type InvoicePhotoProcessJob } from "@guidesk/domain";
import type { MediaStoragePort } from "@guidesk/integrations";
import { cleanUploadedImage, type CleanImageDeps } from "./clean-image.js";
import { runInJobSpan, type JobSpanDeps } from "./span.js";

/**
 * Invoice photos of purchases (spec 029 research R8, SEC-10): the malware scan, then the file
 * processor cleans the image into the media bucket under `media/{business}/{photo}/`; the 1 600 px
 * WebP is the invoice. Every change is conditional on the row still being in `processing`, so a
 * late or repeated job never overwrites the outcome.
 */
export interface InvoicePhotoProcessDeps extends CleanImageDeps {
  db: Database;
  media: MediaStoragePort;
  span?: JobSpanDeps;
}

export type InvoicePhotoOutcome = "ready" | "rejected" | "skipped";

export async function runInvoicePhotoProcess(
  deps: InvoicePhotoProcessDeps,
  job: InvoicePhotoProcessJob,
  now?: Date,
): Promise<InvoicePhotoOutcome> {
  const { db } = deps;
  const [row] = await db
    .select({
      id: invoicePhoto.id,
      businessId: invoicePhoto.businessId,
      status: invoicePhoto.status,
      uploadKey: invoicePhoto.uploadKey,
      createdAt: invoicePhoto.createdAt,
    })
    .from(invoicePhoto)
    .where(eq(invoicePhoto.id, job.photoId))
    .limit(1);
  if (!row || row.status !== "processing") return "skipped";
  const stillProcessing = and(eq(invoicePhoto.id, row.id), eq(invoicePhoto.status, "processing"));
  const prefix = invoiceMediaPrefix(row.businessId, row.id);

  const cleaned = await cleanUploadedImage(
    deps,
    { uploadKey: row.uploadKey, prefix, createdAt: row.createdAt },
    now,
  );
  if ("rejected" in cleaned) {
    const changed = await db
      .update(invoicePhoto)
      .set({ status: "rejected", rejectReason: cleaned.rejected })
      .where(stillProcessing)
      .returning({ id: invoicePhoto.id });
    return changed.length > 0 ? "rejected" : "skipped";
  }
  const large = cleaned.ready.variants.large;
  if (!large) {
    await deps.media.deletePrefix(prefix);
    await db
      .update(invoicePhoto)
      .set({ status: "rejected", rejectReason: "unreadable" })
      .where(stillProcessing);
    return "rejected";
  }
  const saved = await db
    .update(invoicePhoto)
    .set({ status: "ready", objectKey: large.key, rejectReason: null })
    .where(stillProcessing)
    .returning({ id: invoicePhoto.id });
  if (saved.length === 0) {
    await deps.media.deletePrefix(prefix);
    return "skipped";
  }
  return "ready";
}

/**
 * The pg-boss handler (registered with `includeMetadata`): one span per job (constitution VIII),
 * outcome only. When the last attempt fails the photo is rejected, so it never stays in
 * `processing`; the purchase keeps it and staff see it missing (A4).
 */
export function createInvoicePhotoProcessHandler(deps: InvoicePhotoProcessDeps) {
  return async (
    jobs: { id: string; data: unknown; retryCount?: number; retryLimit?: number }[],
  ): Promise<void> => {
    for (const job of jobs) {
      const data = job.data as Partial<InvoicePhotoProcessJob>;
      if (typeof data.photoId !== "string") continue;
      const payload = { photoId: data.photoId };
      try {
        await runInJobSpan(
          { queue: JOB_QUEUES.invoicePhotoProcess },
          async (span) => {
            const outcome = await runInvoicePhotoProcess(deps, payload);
            span.set({ "job.outcome": outcome });
          },
          deps.span,
        );
      } catch (error) {
        const lastAttempt =
          job.retryCount !== undefined &&
          job.retryLimit !== undefined &&
          job.retryCount >= job.retryLimit;
        if (lastAttempt) {
          await deps.db
            .update(invoicePhoto)
            .set({ status: "rejected", rejectReason: "scan_timeout" })
            .where(
              and(eq(invoicePhoto.id, payload.photoId), eq(invoicePhoto.status, "processing")),
            );
        }
        throw error;
      }
    }
  };
}
