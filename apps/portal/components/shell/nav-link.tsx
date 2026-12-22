"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import {
  ADMIN_MORE_DESTINATIONS,
  currentAdminDestination,
  type AdminDestinationId,
} from "../admin/destinations";
import { currentProviderDestination, type ProviderDestinationId } from "../provider/destinations";
import { useWorkspace } from "@/lib/use-workspace";
import { currentDestination, MORE_DESTINATIONS, type DestinationId } from "./destinations";

/** Closes the More list after a choice, since client navigation keeps the popover open. */
function closePopover(event: MouseEvent<HTMLAnchorElement>) {
  const popover = event.currentTarget.closest<HTMLElement>("[popover]");
  if (popover && typeof popover.hidePopover === "function" && popover.matches(":popover-open")) {
    popover.hidePopover();
  }
}

/**
 * A navigation entry that marks itself as the current page (spec FR-005, research R4). The admin
 * frame passes `area="admin"` (spec 027), the provider panel `area="provider"` (spec 029).
 */
export function NavLink({
  id,
  href,
  className,
  children,
  area = "host",
}: {
  /** «account» is the account page under the host «Más» list (spec 035 FR-019), never a menu destination. */
  id: DestinationId | AdminDestinationId | ProviderDestinationId | "account";
  href: string;
  className: string;
  children: ReactNode;
  area?: "host" | "admin" | "provider";
}) {
  const pathname = usePathname();
  const current =
    (area === "admin"
      ? currentAdminDestination(pathname)
      : area === "provider"
        ? currentProviderDestination(pathname)
        : currentDestination(pathname)) === id;
  return (
    <Link
      href={href}
      className={current ? `${className} is-current` : className}
      aria-current={current ? "page" : undefined}
      onClick={closePopover}
    >
      {children}
    </Link>
  );
}

/**
 * An entry of the menu an account with no workspace gets, «Mi cuenta» or «Seguridad» (spec 041
 * FR-012): marked on its own page.
 */
export function PageLink({
  href,
  className,
  children,
}: {
  href: string;
  className: string;
  children: ReactNode;
}) {
  const current = usePathname() === href;
  return (
    <Link
      href={href}
      className={current ? `${className} is-current` : className}
      aria-current={current ? "page" : undefined}
    >
      {children}
    </Link>
  );
}

/**
 * A menu entry for owners and admins only (spec 031 FR-024): shown once the role is known, so an
 * invitado never sees it, even for a moment.
 */
export function ManagersOnly({ children }: { children: ReactNode }) {
  const workspace = useWorkspace();
  return workspace?.canManage ? children : null;
}

/**
 * The More button of the bottom bar; marked when the current page lives under it. The admin frame
 * passes `area="admin"` (spec 033 FR-029) and opens its own list.
 */
export function MoreButton({
  children,
  area = "host",
}: {
  children: ReactNode;
  area?: "host" | "admin";
}) {
  const pathname = usePathname();
  const target = area === "admin" ? "admin-more-menu" : "more-menu";
  const [open, setOpen] = useState(false);
  // Spec 035 FR-019: the button says it opens a menu and whether the menu is open.
  useEffect(() => {
    const menu = document.getElementById(target);
    if (!menu) return;
    const onToggle = (event: Event) => setOpen((event as ToggleEvent).newState === "open");
    menu.addEventListener("toggle", onToggle);
    return () => menu.removeEventListener("toggle", onToggle);
  }, [target]);
  let current: boolean;
  if (area === "admin") {
    const destination = currentAdminDestination(pathname);
    current = destination !== null && ADMIN_MORE_DESTINATIONS.includes(destination);
  } else {
    const destination = currentDestination(pathname);
    current = destination !== null && MORE_DESTINATIONS.includes(destination);
  }
  return (
    <button
      type="button"
      className={current ? "bottom-item is-current" : "bottom-item"}
      popoverTarget={target}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={target}
    >
      {children}
    </button>
  );
}
