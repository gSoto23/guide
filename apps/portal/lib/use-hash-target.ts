"use client";

import { useEffect } from "react";

const PERSON = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

/**
 * Brings the address's `#id` into view on a page whose cards load after the first paint, where the
 * browser's own jump runs before they exist (spec 032c FR-016: the old settings addresses land on
 * their card). It follows the layout while the cards fill in, and stops at the person's first
 * scroll, key or touch, or after a few seconds.
 */
export function useHashTarget(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const bring = () => document.getElementById(id)?.scrollIntoView({ block: "start" });
    const observer = new ResizeObserver(bring);
    observer.observe(document.body);
    const stop = () => {
      observer.disconnect();
      window.clearTimeout(timer);
      for (const event of PERSON) window.removeEventListener(event, stop);
    };
    const timer = window.setTimeout(stop, 3000);
    for (const event of PERSON) window.addEventListener(event, stop, { passive: true });
    bring();
    return stop;
  }, [ready]);
}
