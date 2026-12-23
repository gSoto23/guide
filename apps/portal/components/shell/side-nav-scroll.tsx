"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useMeContext } from "@/lib/me-context";

/** Space between the current entry and the edge it is brought to, in pixels. */
const GAP = 8;

/**
 * Scrolls the sidebar to the current page's entry (spec 042 FR-010). From 1024 px the sidebar
 * scrolls under its foot (spec 041 FR-017), so on a short window the entry of a page low in the
 * menu, such as admin's «Usuarios», sat under the foot. Only the sidebar scrolls, never the page;
 * the host menu's managers-only entries appear once the account loads, so that is checked again.
 */
export function SideNavScroll() {
  const pathname = usePathname();
  const loaded = Boolean(useMeContext()?.me);

  useEffect(() => {
    const entry = document.querySelector<HTMLElement>(".side-nav [aria-current='page']");
    const sidebar = entry?.closest<HTMLElement>(".app-header");
    if (!entry || !sidebar || sidebar.scrollHeight <= sidebar.clientHeight) return;
    const foot = sidebar.querySelector<HTMLElement>(".side-foot");
    // The foot's fade covers the entries just above it (spec 041 FR-017).
    const fade = foot ? Number.parseFloat(getComputedStyle(foot, "::before").height) || 0 : 0;
    const box = sidebar.getBoundingClientRect();
    const item = entry.getBoundingClientRect();
    const bottom = (foot ? foot.getBoundingClientRect().top : box.bottom) - fade;
    if (item.bottom > bottom) sidebar.scrollTop += item.bottom - bottom + GAP;
    else if (item.top < box.top) sidebar.scrollTop -= box.top - item.top + GAP;
  }, [pathname, loaded]);

  return null;
}
