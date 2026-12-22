import { useCallback, useRef } from "react";
import { useMeContext } from "./me-context";

/** Data the server read for a page, and whose and which workspace's it is (spec 042 FR-006). */
export interface ServerRead<T> {
  userId: string;
  workspaceId: string;
  data: T;
}

/**
 * A page's server read, only while the browser shows the same person in the workspace it was read
 * for (spec 042 FR-007). `initial` seeds the page's state; `take()` hands the read over once, and
 * the page's effect sets its state from it instead of fetching. Any later load, another person and
 * another workspace fetch in the browser as before.
 */
export function useServerRead<T>(
  read: ServerRead<T> | null | undefined,
  workspaceId: string | undefined,
): { initial: T | null; take: () => T | null } {
  const userId = useMeContext()?.me?.user.id;
  const pending = useRef(read ?? null);
  const take = useCallback((): T | null => {
    const value = pending.current;
    pending.current = null;
    return dataFor(value, userId, workspaceId);
  }, [userId, workspaceId]);
  return { initial: dataFor(read, userId, workspaceId), take };
}

/** The read's data if it was read for this person in this workspace; otherwise nothing. */
export function dataFor<T>(
  read: ServerRead<T> | null | undefined,
  userId: string | undefined,
  workspaceId: string | undefined,
): T | null {
  if (!read || !userId || !workspaceId) return null;
  return read.userId === userId && read.workspaceId === workspaceId ? read.data : null;
}
