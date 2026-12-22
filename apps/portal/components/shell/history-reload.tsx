"use client";

import { useEffect } from "react";

/**
 * A host page the browser brings back from its back-forward cache loads again (spec 042 FR-008),
 * so the server decides what it shows: after signing out, Back never shows the account's page.
 */
export function HistoryReload() {
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  return null;
}
