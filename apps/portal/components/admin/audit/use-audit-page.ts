"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AuditCounts, AuditPage } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { withDemo } from "@/lib/admin/demo";
import { useAdminAccessCheck } from "../admin-actions";

/**
 * One A4 list (spec 033 FR-014, FR-017, FR-025, FR-027): the first page of `path`, «Cargar más»
 * for the next 50, the tab counts each answer carries, and a reload after a write.
 */
export function useAuditPage<T, P extends AuditPage<T> = AuditPage<T>>(
  path: string,
  includeDemo: boolean,
  onCounts: (counts: AuditCounts) => void,
) {
  const [data, setData] = useState<P | null>(null);
  const [items, setItems] = useState<T[]>([]);
  const [failed, setFailed] = useState(false);
  const checkAccess = useAdminAccessCheck();
  const pending = useRef<AbortController | null>(null);
  const counts = useRef(onCounts);
  useEffect(() => {
    counts.current = onCounts;
  });

  const fetchPage = useCallback(
    async (page: number) => {
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      try {
        const separator = path.includes("?") ? "&" : "?";
        const next = await apiFetch<P>(withDemo(`${path}${separator}page=${page}`, includeDemo), {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setData(next);
        setItems((current) => (page === 1 ? next.items : [...current, ...next.items]));
        setFailed(false);
        counts.current(next.counts);
      } catch (caught) {
        if (controller.signal.aborted) return;
        setFailed(true);
        await checkAccess(caught);
      }
    },
    [path, includeDemo, checkAccess],
  );

  useEffect(() => {
    setData(null);
    setItems([]);
    void fetchPage(1);
    return () => pending.current?.abort();
  }, [fetchPage]);

  return {
    data,
    items,
    failed,
    reload: () => fetchPage(1),
    more: data?.hasMore ? () => fetchPage(data.page + 1) : null,
  };
}
