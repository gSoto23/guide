/**
 * The offline queue's size (spec 029 FR-026, SEC-24): at most 20 purchases or 10 MB per phone,
 * counting each photo's bytes plus 1 KB for the rest of its record.
 */
export const QUEUE_MAX_PURCHASES = 20;
export const QUEUE_MAX_BYTES = 10 * 1024 * 1024;
export const QUEUE_RECORD_OVERHEAD_BYTES = 1024;

export interface QueueSize {
  count: number;
  bytes: number;
}

/** The size of a queue holding photos of these sizes. */
export function queueSize(photoBytes: readonly number[]): QueueSize {
  return {
    count: photoBytes.length,
    bytes: photoBytes.reduce((sum, bytes) => sum + bytes + QUEUE_RECORD_OVERHEAD_BYTES, 0),
  };
}

/** True when one more purchase with a photo of `photoBytes` still fits. */
export function canQueue(size: QueueSize, photoBytes: number): boolean {
  return (
    size.count + 1 <= QUEUE_MAX_PURCHASES &&
    size.bytes + photoBytes + QUEUE_RECORD_OVERHEAD_BYTES <= QUEUE_MAX_BYTES
  );
}
