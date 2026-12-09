import type { ObjectStoragePort } from "@guidesk/integrations";

/** Thrown while the scan result is not in yet, so pg-boss retries the job. */
export class ScanPendingError extends Error {
  constructor() {
    super("malware scan pending");
  }
}

/**
 * The malware scan's verdict on an upload (feature 003 research R9, SEC-10), shared by every job
 * that reads uploads. In AWS the result must be in before the file is read; a threat or a failed
 * scan deletes the upload. Locally there is no scan.
 */
export async function awaitScan(
  storage: ObjectStoragePort,
  objectKey: string,
  requireScan: boolean,
): Promise<"clean" | "malware" | "unreadable"> {
  if (!requireScan) return "clean";
  const scan = await storage.scanStatus(objectKey);
  if (scan === "pending") throw new ScanPendingError();
  if (scan === "threats" || scan === "failed") {
    await storage.delete(objectKey);
    return scan === "threats" ? "malware" : "unreadable";
  }
  return "clean";
}

const FILE_REASONS = new Set([
  "unsupported_type",
  "too_large",
  "too_long",
  "unsupported_codec",
  "unreadable",
  "password_protected",
  "active_content",
]);

/** The reject reason for a file processor error; anything unexpected reads as unreadable. */
export function fileRejectReason(error: string): string {
  return FILE_REASONS.has(error) ? error : "unreadable";
}
