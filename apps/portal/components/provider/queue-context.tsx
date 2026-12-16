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
import type { ProviderPurchaseView } from "@guidesk/contracts";
import { sendPurchase, type PurchaseDraft } from "@/lib/provider/purchase";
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
  /** What the server answered for each purchase sent from the queue, by send id. */
  delivered: Record<string, ProviderPurchaseView>;
  /** The kept purchase the page on screen already talks about; the banner leaves it out. */
  onPage: string | null;
  setOnPage(validationId: string | null): void;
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
  const [delivered, setDelivered] = useState<Record<string, ProviderPurchaseView>>({});
  const [onPage, setOnPage] = useState<string | null>(null);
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
    const send = async (record: QueuedPurchase) => {
      const view = await sendPurchase(record);
      setDelivered((current) => ({ ...current, [record.sendId]: view }));
    };
    const instance = new PurchaseQueue(indexedDbStore(), send, () => void refresh());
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
      delivered,
      onPage,
      setOnPage,
      add: async (draft) => (queue.current ? queue.current.add(draft) : "full"),
      sendNow: run,
      discard: async (validationId) => {
        await queue.current?.discard(validationId);
      },
      clear: async () => {
        await queue.current?.clear();
      },
    }),
    [delivered, onPage, records, run, sending, sent],
  );
  return <QueueContext.Provider value={value}>{children}</QueueContext.Provider>;
}

export function useQueue(): QueueContextValue {
  const value = useContext(QueueContext);
  if (!value) throw new Error("useQueue outside QueueProvider");
  return value;
}
