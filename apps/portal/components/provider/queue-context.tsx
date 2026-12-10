"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { PurchaseDraft } from "@/lib/provider/purchase";
import {
  indexedDbStore,
  PurchaseQueue,
  startSender,
  type QueuedPurchase,
} from "@/lib/provider/queue";

export interface QueueContextValue {
  records: QueuedPurchase[];
  waiting: number;
  sending: boolean;
  /** Purchases the queue has sent since the panel opened; Compras reloads when it moves. */
  sent: number;
  add(draft: PurchaseDraft & { code: string }): Promise<"queued" | "full">;
  sendNow(): Promise<number>;
  discard(validationId: string): Promise<void>;
  clear(): Promise<void>;
}

const QueueContext = createContext<QueueContextValue | null>(null);

/**
 * The phone's purchase queue for every tab (spec 029 US4, FR-025): one `PurchaseQueue` on the
 * browser's IndexedDB, sent on load, on `online` and every 30 s while the panel is open.
 */
export function QueueProvider({ children }: { children: ReactNode }) {
  const [records, setRecords] = useState<QueuedPurchase[]>([]);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(0);
  const queue = useRef<PurchaseQueue | null>(null);

  const refresh = useCallback(async () => {
    if (!queue.current) return;
    setRecords(await queue.current.list().catch(() => []));
  }, []);

  const run = useCallback(async () => {
    const instance = queue.current;
    if (!instance) return 0;
    setSending(true);
    try {
      const count = await instance.sendAll();
      if (count > 0) setSent((value) => value + count);
      return count;
    } finally {
      setSending(false);
    }
  }, []);

  useEffect(() => {
    if (typeof indexedDB === "undefined") return;
    const instance = new PurchaseQueue(indexedDbStore(), undefined, () => void refresh());
    queue.current = instance;
    void refresh();
    const stop = startSender({ list: () => instance.list(), sendAll: run });
    return () => {
      stop();
      queue.current = null;
    };
  }, [refresh, run]);

  const value = useMemo<QueueContextValue>(
    () => ({
      records,
      waiting: records.filter((item) => item.state === "waiting").length,
      sending,
      sent,
      add: async (draft) => (queue.current ? queue.current.add(draft) : "full"),
      sendNow: run,
      discard: async (validationId) => {
        await queue.current?.discard(validationId);
      },
      clear: async () => {
        await queue.current?.clear();
      },
    }),
    [records, run, sending, sent],
  );
  return <QueueContext.Provider value={value}>{children}</QueueContext.Provider>;
}

export function useQueue(): QueueContextValue {
  const value = useContext(QueueContext);
  if (!value) throw new Error("useQueue outside QueueProvider");
  return value;
}
