import { useCallback, useRef } from "react";

/** Data the server read for a page, and the workspace it was read for (spec 042 FR-006). */
export interface ServerRead<T> {
  workspaceId: string;
  data: T;
}

/**
 * A page's server read, only while the browser shows the workspace it was read for (spec 042
 * FR-007). `initial` seeds the page's state; `take()` hands the read over once, so the first load
 * skips its fetch. Any later load, and any other workspace, fetches in the browser as before.
 */
export function useServerRead<T>(
  read: ServerRead<T> | null | undefined,
  workspaceId: string | undefined,
): { initial: T | null; take: () => T | null } {
  const pending = useRef(read ?? null);
  const take = useCallback((): T | null => {
    const value = pending.current;
    pending.current = null;
    return value && value.workspaceId === workspaceId ? value.data : null;
  }, [workspaceId]);
  return { initial: read && read.workspaceId === workspaceId ? read.data : null, take };
}
