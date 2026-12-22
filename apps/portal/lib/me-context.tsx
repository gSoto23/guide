"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { MeResponse } from "@guidesk/contracts";
import { ApiError, apiFetch } from "./api";
import { leaveSignedOut } from "@/lib/full-load";

interface MeContextValue {
  me: MeResponse | null;
  /** /me failed for a reason other than being signed out: never read as «no workspace» (spec 041 FR-015). */
  failed: boolean;
  /** Reloads /me, for example after switching or creating a workspace. */
  refresh: () => Promise<void>;
}

const MeContext = createContext<MeContextValue | null>(null);

/**
 * Loads /api/v1/me once for every signed-in screen and shares it, so the workspace switcher and
 * the page always agree on the current workspace (US4). Signed-out visitors go to sign-in.
 */
export function MeProvider({
  locale,
  initialMe = null,
  children,
}: {
  locale: string;
  /** `/me` as the server read it for this page (spec 042 FR-006); the first load then skips it. */
  initialMe?: MeResponse | null;
  children: ReactNode;
}) {
  const [me, setMe] = useState<MeResponse | null>(initialMe);
  const given = useRef(initialMe);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setMe(await apiFetch<MeResponse>("/api/v1/me"));
      setFailed(false);
    } catch (error) {
      if (error instanceof ApiError && error.problem.status === 401) {
        leaveSignedOut(`/${locale}/sign-in`);
      } else {
        setFailed(true);
      }
    }
  }, [locale]);

  useEffect(() => {
    if (given.current) {
      given.current = null;
      return;
    }
    void refresh();
  }, [refresh]);

  return <MeContext.Provider value={{ me, failed, refresh }}>{children}</MeContext.Provider>;
}

export function useMeContext(): MeContextValue | null {
  return useContext(MeContext);
}
