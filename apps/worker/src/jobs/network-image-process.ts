import { eq } from "drizzle-orm";
import { networkImage, type Database } from "@guidesk/db";
import { JOB_QUEUES, type NetworkImageProcessJob } from "@guidesk/domain";
import type { ObjectStoragePort, SandboxPort } from "@guidesk/integrations";
import { awaitScan, fileRejectReason } from "./scan.js";
import { runInJobSpan, type JobSpanDeps } from "./span.js";

/**
 * Staff photos of businesses and souvenirs (spec 027 research R11, SEC-10): waits for the malware
 * scan, has the file processor clean the image into the media bucket (real type checked, rotated,
 * resized, re-encoded, metadata stripped), and marks it ready or rejected. The file processor
 * deletes the upload in every case.
 */
export interface NetworkImageProcessDeps {
  db: Database;
  sandbox: SandboxPort;
  storage: ObjectStoragePort;
  requireScan: boolean;
  span?: JobSpanDeps;
}

export type NetworkImageOutcome = "ready" | "rejected" | "skipped";

export async function runNetworkImageProcess(
  deps: NetworkImageProcessDeps,
  job: NetworkImageProcessJob,
): Promise<NetworkImageOutcome> {
  const { db } = deps;
  const [row] = await db
    .select({
      id: networkImage.id,
      status: networkImage.status,
      uploadKey: networkImage.uploadKey,
      prefix: networkImage.objectPrefix,
    })
    .from(networkImage)
    .where(eq(networkImage.id, job.imageId))
    .limit(1);
  if (!row || row.status !== "processing") return "skipped";

  const reject = async (reason: string): Promise<NetworkImageOutcome> => {
    await db
      .update(networkImage)
      .set({ status: "rejected", rejectReason: reason })
      .where(eq(networkImage.id, row.id));
    return "rejected";
  };

  const scan = await awaitScan(deps.storage, row.uploadKey, deps.requireScan);
  if (scan !== "clean") return reject(scan);

  const response = await deps.sandbox.processFile({
    objectKey: row.uploadKey,
    purpose: "media_image",
    mediaPrefix: row.prefix,
  });
  if ("error" in response) return reject(fileRejectReason(response.error));
  if (!("media" in response) || response.media.kind !== "image") return reject("unreadable");
  await db
    .update(networkImage)
    .set({
      status: "ready",
      variants: response.media.variants,
      width: response.media.width ?? null,
      height: response.media.height ?? null,
      rejectReason: null,
    })
    .where(eq(networkImage.id, row.id));
  return "ready";
}

/** The pg-boss handler: one span per job (constitution VIII), outcome only. */
export function createNetworkImageProcessHandler(deps: NetworkImageProcessDeps) {
  return async (jobs: { id: string; data: unknown }[]): Promise<void> => {
    for (const job of jobs) {
      const data = job.data as Partial<NetworkImageProcessJob>;
      if (typeof data.imageId !== "string") continue;
      const payload = { imageId: data.imageId };
      await runInJobSpan(
        { queue: JOB_QUEUES.networkImageProcess },
        async (span) => {
          const outcome = await runNetworkImageProcess(deps, payload);
          span.set({ "job.outcome": outcome });
        },
        deps.span,
      );
    }
  };
}
