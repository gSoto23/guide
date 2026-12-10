import { describe, expect, it } from "vitest";
import {
  canQueue,
  QUEUE_MAX_BYTES,
  QUEUE_MAX_PURCHASES,
  QUEUE_RECORD_OVERHEAD_BYTES,
  queueSize,
} from "../../src/index.js";

describe("the offline queue's size (spec 029 FR-026)", () => {
  it("counts each photo plus 1 KB", () => {
    expect(queueSize([500, 1000])).toEqual({ count: 2, bytes: 1500 + 2 * 1024 });
  });

  it("refuses the 21st purchase", () => {
    const nineteen = queueSize(Array(QUEUE_MAX_PURCHASES - 1).fill(1000));
    expect(canQueue(nineteen, 1000)).toBe(true);
    const twenty = queueSize(Array(QUEUE_MAX_PURCHASES).fill(1000));
    expect(canQueue(twenty, 1000)).toBe(false);
  });

  it("refuses anything that passes 10 MB", () => {
    const almostFull = { count: 3, bytes: QUEUE_MAX_BYTES - 500 * 1024 };
    expect(canQueue(almostFull, 500 * 1024 - QUEUE_RECORD_OVERHEAD_BYTES)).toBe(true);
    expect(canQueue(almostFull, 500 * 1024)).toBe(false);
  });
});
