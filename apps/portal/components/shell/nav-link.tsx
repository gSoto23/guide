"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { currentAdminDestination, type AdminDestinationId } from "../admin/destinations";
import { currentProviderDestination, type ProviderDestinationId } from "../provider/destinations";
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
  id: DestinationId | AdminDestinationId | ProviderDestinationId;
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

/** The More button of the bottom bar; marked when the current page lives under it. */
export function MoreButton({ children }: { children: ReactNode }) {
  const destination = currentDestination(usePathname());
  const current = destination !== null && MORE_DESTINATIONS.includes(destination);
  return (
    <button
      type="button"
      className={current ? "bottom-item is-current" : "bottom-item"}
      popoverTarget="more-menu"
    >
      {children}
    </button>
  );
}
