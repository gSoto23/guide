import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api";
import type { PurchaseDraft } from "../lib/provider/purchase";
import {
  PurchaseQueue,
  SEND_INTERVAL_MS,
  startSender,
  type QueuedPurchase,
  type QueueStore,
  type SenderEnvironment,
} from "../lib/provider/queue";

/**
 * Spec 029 T042 (FR-024 to FR-028): the purchases kept on the phone, with an in-memory double of
 * the IndexedDB store. Keyed by validation, 20 records or 10 MB, oldest first, one at a time; a
 * lost connection keeps the record, a refusal marks it with the reason, a success removes it.
 */
function memoryStore(): QueueStore & { records: Map<string, QueuedPurchase> } {
  const records = new Map<string, QueuedPurchase>();
  return {
    records,
    // Newest first, so the queue's own order is what the tests see.
    list: async () => [...records.values()].reverse(),
    put: async (record) => {
      records.set(record.validationId, record);
    },
    remove: async (validationId) => {
      records.delete(validationId);
    },
  };
}

let clock = Date.parse("2026-12-09T15:00:00Z");
function draft(n: number, photoBytes = 300 * 1024): PurchaseDraft & { code: string } {
  return {
    businessId: "b0000000-0000-4000-8000-000000000001",
    validationId: `v0000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    sendId: `s0000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    code: `EGR-AAAA-${String(n).padStart(4, "0")}`,
    totalCrc: 1000 * n,
    photo: new Blob([new Uint8Array(photoBytes)]),
    latitude: 11.93,
    longitude: -85.95,
    accuracyM: 15,
    deviceTime: new Date(clock).toISOString(),
  };
}

/** Adds with the clock a second later than the last add, so `savedAt` orders them. */
async function add(queue: PurchaseQueue, item: PurchaseDraft & { code: string }) {
  clock += 1000;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(clock);
  try {
    return await queue.add(item);
  } finally {
    vi.useRealTimers();
  }
}

describe("PurchaseQueue", () => {
  it("keeps one record per validation and refuses the 21st purchase or more than 10 MB", async () => {
    const store = memoryStore();
    const queue = new PurchaseQueue(store, async () => undefined);
    for (let n = 1; n <= 20; n += 1) expect(await add(queue, draft(n, 10 * 1024))).toBe("queued");
    expect(await add(queue, draft(1, 10 * 1024))).toBe("queued");
    expect(store.records.size).toBe(20);
    expect(await add(queue, draft(21, 10 * 1024))).toBe("full");

    const big = new PurchaseQueue(memoryStore(), async () => undefined);
    for (let n = 1; n <= 19; n += 1) expect(await add(big, draft(n, 500 * 1024))).toBe("queued");
    expect(await add(big, draft(20, 900 * 1024))).toBe("full");
    expect(await add(big, draft(20, 500 * 1024))).toBe("queued");
  });

  it("keeps and sends a purchase without a photo (spec 039 FR-030)", async () => {
    const store = memoryStore();
    const sent: (Blob | null)[] = [];
    const queue = new PurchaseQueue(store, async (item) => {
      sent.push(item.photo);
    });
    expect(await add(queue, { ...draft(1), photo: null })).toBe("queued");
    expect(await queue.sendAll()).toBe(1);
    expect(sent).toEqual([null]);
    expect(store.records.size).toBe(0);
  });

  it("sends oldest first, one at a time, and removes what the server took", async () => {
    const store = memoryStore();
    const sent: string[] = [];
    let running = 0;
    const queue = new PurchaseQueue(store, async (item) => {
      running += 1;
      expect(running).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 1));
      sent.push(item.code);
      running -= 1;
    });
    for (const n of [3, 1, 2]) await add(queue, draft(n));
    const [first, second] = [queue.sendAll(), queue.sendAll()];
    expect(first).toBe(second);
    expect(await first).toBe(3);
    expect(sent).toEqual(["EGR-AAAA-0003", "EGR-AAAA-0001", "EGR-AAAA-0002"]);
    expect(store.records.size).toBe(0);
  });

  it("keeps the record on a lost connection, a lost session or a rate limit, and stops there", async () => {
    for (const status of [0, 401, 429, 500, 503]) {
      const store = memoryStore();
      const tried: string[] = [];
      const queue = new PurchaseQueue(store, async (item) => {
        tried.push(item.code);
        throw new ApiError({ status, code: status === 0 ? "network" : "failed" });
      });
      await add(queue, draft(1));
      await add(queue, draft(2));
      expect(await queue.sendAll(), String(status)).toBe(0);
      expect(tried).toEqual(["EGR-AAAA-0001"]);
      expect([...store.records.values()].every((item) => item.state === "waiting")).toBe(true);
    }
  });

  it("marks a refusal with its reason, goes on with the next one, and discards on request", async () => {
    const store = memoryStore();
    const queue = new PurchaseQueue(store, async (item) => {
      if (item.code === "EGR-AAAA-0001") {
        throw new ApiError({ status: 409, code: "already_registered" });
      }
      if (item.code === "EGR-AAAA-0002") {
        throw new ApiError({ status: 422, code: "validation_expired" });
      }
    });
    for (const n of [1, 2, 3]) await add(queue, draft(n));
    expect(await queue.sendAll()).toBe(1);
    const left = await queue.list();
    expect(left.map((item) => [item.code, item.state, item.reason])).toEqual([
      ["EGR-AAAA-0001", "refused", "already_registered"],
      ["EGR-AAAA-0002", "refused", "validation_expired"],
    ]);
    // A refused record is not sent again.
    expect(await queue.sendAll()).toBe(0);
    await queue.discard(left[0]!.validationId);
    expect((await queue.list()).map((item) => item.code)).toEqual(["EGR-AAAA-0002"]);
    await queue.clear();
    expect(store.records.size).toBe(0);
  });
});

describe("startSender", () => {
  function environment() {
    const listeners = new Set<() => void>();
    const timers = new Map<number, () => void>();
    let next = 1;
    const env: SenderEnvironment & {
      online: () => void;
      fire: () => void;
      timers: Map<number, () => void>;
      listeners: Set<() => void>;
    } = {
      addEventListener: (_type, listener) => listeners.add(listener),
      removeEventListener: (_type, listener) => listeners.delete(listener),
      setInterval: (handler, ms) => {
        expect(ms).toBe(SEND_INTERVAL_MS);
        timers.set(next, handler);
        return next++;
      },
      clearInterval: (handle) => timers.delete(handle as number),
      online: () => listeners.forEach((listener) => listener()),
      fire: () => timers.forEach((handler) => handler()),
      timers,
      listeners,
    };
    return env;
  }
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

  it("sends on load, on online and every 30 s only while records wait", async () => {
    const store = memoryStore();
    let up = false;
    let sends = 0;
    const queue = new PurchaseQueue(store, async () => {
      sends += 1;
      if (!up) throw new ApiError({ status: 0, code: "network" });
    });
    await add(queue, draft(1));
    const env = environment();
    const stop = startSender(queue, env);
    await settle();
    expect(sends).toBe(1);
    expect(env.timers.size).toBe(1);

    env.fire();
    await settle();
    expect(sends).toBe(2);

    up = true;
    env.online();
    await settle();
    expect(sends).toBe(3);
    expect(store.records.size).toBe(0);
    expect(env.timers.size).toBe(0);

    stop();
    expect(env.listeners.size).toBe(0);
  });

  it("sets no timer when nothing waits", async () => {
    const env = environment();
    const stop = startSender(new PurchaseQueue(memoryStore(), async () => undefined), env);
    await settle();
    expect(env.timers.size).toBe(0);
    stop();
  });
});
