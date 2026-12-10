import { canQueue, queueSize } from "@guidesk/domain";
import { ApiError } from "@/lib/api";
import { sendPurchase, type PurchaseDraft } from "./purchase";

/**
 * The purchases kept on the phone when the signal drops (spec 029 US4, FR-024 to FR-028, research
 * R9, ADR-0013): a small hand-written IndexedDB store keyed by validation, at most 20 purchases or
 * 10 MB, sent one at a time, oldest first, while the panel is open. iOS Safari has no Background
 * Sync, so nothing is sent with the panel closed.
 */
export interface QueuedPurchase extends PurchaseDraft {
  code: string;
  savedAt: string;
  state: "waiting" | "refused";
  /** Why the server refused it: a problem code. */
  reason?: string;
}

export interface QueueStore {
  list(): Promise<QueuedPurchase[]>;
  put(record: QueuedPurchase): Promise<void>;
  remove(validationId: string): Promise<void>;
}

const DATABASE = "guidesk-provider";
const STORE = "purchases";

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

/** The browser's IndexedDB: one database, one store keyed by `validationId`. */
export function indexedDbStore(factory: IDBFactory = indexedDB): QueueStore {
  let opened: Promise<IDBDatabase> | null = null;
  const open = () => {
    opened ??= new Promise((resolve, reject) => {
      const req = factory.open(DATABASE, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(STORE, { keyPath: "validationId" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB unavailable"));
    });
    return opened;
  };
  const store = async (mode: IDBTransactionMode) =>
    (await open()).transaction(STORE, mode).objectStore(STORE);
  return {
    list: async () => request((await store("readonly")).getAll() as IDBRequest<QueuedPurchase[]>),
    put: async (record) => {
      await request((await store("readwrite")).put(record));
    },
    remove: async (validationId) => {
      await request((await store("readwrite")).delete(validationId));
    },
  };
}

export type SendOutcome = "sent" | "refused" | "kept";

/**
 * Why a failed send from the form keeps the purchase on the phone (FR-024), or null to show the
 * error: nothing answered (`offline`), or the session ended (`signed_out`, a 401), which the queue
 * sends once the person signs in again. Any other answer, a server error included, is shown to
 * the cashier instead.
 */
export function keptReason(error: unknown): "offline" | "signed_out" | null {
  if (!(error instanceof ApiError)) return null;
  if (error.problem.status === 0) return "offline";
  if (error.problem.status === 401) return "signed_out";
  return null;
}

/** A refusal the server will repeat: anything 4xx but a lost session (FR-027, FR-028). */
export function isRefusal(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    error.problem.status >= 400 &&
    error.problem.status < 500 &&
    error.problem.status !== 401 &&
    error.problem.status !== 429
  );
}

export class PurchaseQueue {
  private sending: Promise<number> | null = null;

  constructor(
    private readonly store: QueueStore,
    private readonly send: (record: QueuedPurchase) => Promise<unknown> = sendPurchase,
    private readonly onChange: () => void = () => undefined,
  ) {}

  /** Oldest first. */
  async list(): Promise<QueuedPurchase[]> {
    const records = await this.store.list();
    return records.sort((a, b) => a.savedAt.localeCompare(b.savedAt));
  }

  /** Keeps a purchase; `full` when 20 purchases or 10 MB are already waiting (FR-026). */
  async add(draft: PurchaseDraft & { code: string }): Promise<"queued" | "full"> {
    const others = (await this.list()).filter((item) => item.validationId !== draft.validationId);
    const size = queueSize(others.map((item) => item.photo.size));
    if (!canQueue(size, draft.photo.size)) return "full";
    await this.store.put({ ...draft, savedAt: new Date().toISOString(), state: "waiting" });
    this.onChange();
    return "queued";
  }

  async discard(validationId: string): Promise<void> {
    await this.store.remove(validationId);
    this.onChange();
  }

  /** On sign-out: the photos and amounts do not stay on a shared phone. */
  async clear(): Promise<void> {
    for (const record of await this.store.list()) await this.store.remove(record.validationId);
    this.onChange();
  }

  /**
   * Sends the waiting purchases one at a time, oldest first, and stops at the first one that
   * cannot reach the server (it stays for the next try). Resolves with how many were sent; a
   * call while a round runs joins it.
   */
  sendAll(): Promise<number> {
    this.sending ??= this.round().finally(() => {
      this.sending = null;
    });
    return this.sending;
  }

  private async round(): Promise<number> {
    let sent = 0;
    for (const record of await this.list()) {
      if (record.state !== "waiting") continue;
      const outcome = await this.sendOne(record);
      if (outcome === "kept") break;
      if (outcome === "sent") sent += 1;
    }
    return sent;
  }

  private async sendOne(record: QueuedPurchase): Promise<SendOutcome> {
    try {
      await this.send(record);
    } catch (error) {
      if (!isRefusal(error)) return "kept";
      await this.store.put({ ...record, state: "refused", reason: error.problem.code });
      this.onChange();
      return "refused";
    }
    await this.store.remove(record.validationId);
    this.onChange();
    return "sent";
  }
}

export const SEND_INTERVAL_MS = 30_000;

export interface SenderEnvironment {
  addEventListener(type: "online", listener: () => void): void;
  removeEventListener(type: "online", listener: () => void): void;
  setInterval(handler: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

/**
 * Sends on load, on the `online` event and every 30 s while purchases wait (FR-025). Returns the
 * function that stops it, for when the panel closes.
 */
export function startSender(
  queue: Pick<PurchaseQueue, "list" | "sendAll">,
  environment: SenderEnvironment = window as unknown as SenderEnvironment,
): () => void {
  let timer: unknown = null;
  const tick = async () => {
    await queue.sendAll().catch(() => 0);
    const waiting = (await queue.list().catch(() => [])).some((item) => item.state === "waiting");
    if (waiting && timer === null)
      timer = environment.setInterval(() => void tick(), SEND_INTERVAL_MS);
    if (!waiting && timer !== null) {
      environment.clearInterval(timer);
      timer = null;
    }
  };
  const online = () => void tick();
  environment.addEventListener("online", online);
  void tick();
  return () => {
    environment.removeEventListener("online", online);
    if (timer !== null) environment.clearInterval(timer);
  };
}
