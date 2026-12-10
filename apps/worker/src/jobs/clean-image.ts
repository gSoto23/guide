import type { ObjectStoragePort, SandboxPort } from "@guidesk/integrations";
import { awaitScan, fileRejectReason, ScanPendingError } from "./scan.js";

/**
 * How long a photo may wait for its malware scan (spec 027 review D-07). The scan takes up to 2
 * minutes; past this the photo is rejected instead of staying in «Revisando» for ever.
 */
export const IMAGE_SCAN_TIMEOUT_MS = 10 * 60_000;

export interface CleanImageDeps {
  sandbox: SandboxPort;
  storage: ObjectStoragePort;
  requireScan: boolean;
}

export type CleanImageResult =
  | {
      ready: {
        variants: Record<string, { key: string; bytes: number; contentType?: string }>;
        width: number | null;
        height: number | null;
      };
    }
  | { rejected: string };

/**
 * One uploaded photo through the malware scan and the file processor's `media_image` purpose
 * (real type checked, rotated, re-encoded to WebP at 1 600 and 640 px, metadata stripped), into the
 * media bucket under `prefix`. The file processor deletes the upload in every case. Throws
 * `ScanPendingError` while the scan may still come, so the job retries.
 */
export async function cleanUploadedImage(
  deps: CleanImageDeps,
  file: { uploadKey: string; prefix: string; createdAt: Date },
  now: Date = new Date(),
): Promise<CleanImageResult> {
  let scan: Awaited<ReturnType<typeof awaitScan>>;
  try {
    scan = await awaitScan(deps.storage, file.uploadKey, deps.requireScan);
  } catch (error) {
    if (!(error instanceof ScanPendingError)) throw error;
    if (now.getTime() - file.createdAt.getTime() < IMAGE_SCAN_TIMEOUT_MS) throw error;
    await deps.storage.delete(file.uploadKey);
    return { rejected: "scan_timeout" };
  }
  if (scan !== "clean") return { rejected: scan };
  const response = await deps.sandbox.processFile({
    objectKey: file.uploadKey,
    purpose: "media_image",
    mediaPrefix: file.prefix,
  });
  if ("error" in response) return { rejected: fileRejectReason(response.error) };
  if (!("media" in response) || response.media.kind !== "image") return { rejected: "unreadable" };
  return {
    ready: {
      variants: response.media.variants,
      width: response.media.width ?? null,
      height: response.media.height ?? null,
    },
  };
}
