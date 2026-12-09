import { and, eq } from "drizzle-orm";
import { networkImage, type Database } from "@guidesk/db";
import { JOB_QUEUES, type NetworkImageProcessJob } from "@guidesk/domain";
import type { MediaStoragePort, ObjectStoragePort, SandboxPort } from "@guidesk/integrations";
import { awaitScan, fileRejectReason, ScanPendingError } from "./scan.js";
import { runInJobSpan, type JobSpanDeps } from "./span.js";

/**
 * Staff photos of businesses and souvenirs (spec 027 research R11, SEC-10): waits for the malware
 * scan, has the file processor clean the image into the media bucket (real type checked, rotated,
 * resized, re-encoded, metadata stripped), and marks it ready or rejected. The file processor
 * deletes the upload in every case. Every change is conditional on the row still being in
 * `processing`, so a late or repeated job never overwrites the outcome or a deleted photo.
 */
export interface NetworkImageProcessDeps {
  db: Database;
  sandbox: SandboxPort;
  storage: ObjectStoragePort;
  media: MediaStoragePort;
  requireScan: boolean;
  span?: JobSpanDeps;
}

export type NetworkImageOutcome = "ready" | "rejected" | "skipped";

/**
 * How long a photo may wait for its malware scan (spec 027 review D-07). The scan takes up to 2
 * minutes; past this the photo is rejected instead of staying in «Revisando» for ever.
 */
export const NETWORK_IMAGE_SCAN_TIMEOUT_MS = 10 * 60_000;

export async function runNetworkImageProcess(
  deps: NetworkImageProcessDeps,
  job: NetworkImageProcessJob,
  now?: Date,
): Promise<NetworkImageOutcome> {
  const { db } = deps;
  const [row] = await db
    .select({
      id: networkImage.id,
      status: networkImage.status,
      uploadKey: networkImage.uploadKey,
      prefix: networkImage.objectPrefix,
      createdAt: networkImage.createdAt,
    })
    .from(networkImage)
    .where(eq(networkImage.id, job.imageId))
    .limit(1);
  if (!row || row.status !== "processing") return "skipped";
  const stillProcessing = and(eq(networkImage.id, row.id), eq(networkImage.status, "processing"));

  const reject = async (reason: string): Promise<NetworkImageOutcome> => {
    const changed = await db
      .update(networkImage)
      .set({ status: "rejected", rejectReason: reason })
      .where(stillProcessing)
      .returning({ id: networkImage.id });
    return changed.length > 0 ? "rejected" : "skipped";
  };

  let scan: Awaited<ReturnType<typeof awaitScan>>;
  try {
    scan = await awaitScan(deps.storage, row.uploadKey, deps.requireScan);
  } catch (error) {
    if (!(error instanceof ScanPendingError)) throw error;
    if ((now ?? new Date()).getTime() - row.createdAt.getTime() < NETWORK_IMAGE_SCAN_TIMEOUT_MS) {
      throw error;
    }
    await deps.storage.delete(row.uploadKey);
    return reject("scan_timeout");
  }
  if (scan !== "clean") return reject(scan);

  const response = await deps.sandbox.processFile({
    objectKey: row.uploadKey,
    purpose: "media_image",
    mediaPrefix: row.prefix,
  });
  if ("error" in response) return reject(fileRejectReason(response.error));
  if (!("media" in response) || response.media.kind !== "image") return reject("unreadable");
  const saved = await db
    .update(networkImage)
    .set({
      status: "ready",
      variants: response.media.variants,
      width: response.media.width ?? null,
      height: response.media.height ?? null,
      rejectReason: null,
    })
    .where(stillProcessing)
    .returning({ id: networkImage.id });
  if (saved.length === 0) {
    // Staff removed the photo while it was processed: nothing may stay in the media bucket.
    await deps.media.deletePrefix(row.prefix);
    return "skipped";
  }
  return "ready";
}

/**
 * The pg-boss handler (registered with `includeMetadata`): one span per job (constitution VIII),
 * outcome only. When the last attempt fails, for example with the file processor down, the photo
 * is rejected so it never stays in «Revisando» (spec 027 review D-07).
 */
export function createNetworkImageProcessHandler(deps: NetworkImageProcessDeps) {
  return async (
    jobs: { id: string; data: unknown; retryCount?: number; retryLimit?: number }[],
  ): Promise<void> => {
    for (const job of jobs) {
      const data = job.data as Partial<NetworkImageProcessJob>;
      if (typeof data.imageId !== "string") continue;
      const payload = { imageId: data.imageId };
      try {
        await runInJobSpan(
          { queue: JOB_QUEUES.networkImageProcess },
          async (span) => {
            const outcome = await runNetworkImageProcess(deps, payload);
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
            .update(networkImage)
            .set({ status: "rejected", rejectReason: "scan_timeout" })
            .where(
              and(eq(networkImage.id, payload.imageId), eq(networkImage.status, "processing")),
            );
        }
        throw error;
      }
    }
  };
}
