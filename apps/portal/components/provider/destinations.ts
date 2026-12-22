/**
 * The provider panel's places (spec 029 FR-001, UI plan §4.1): Validar is the default; Estado,
 * with the amount owed, is the Dueño's only (founder decision, 2026-12-10); Reservas shows for a
 * business that takes bookings (spec 030 FR-010), or still has bookings to see (spec 039 review).
 */
export type ProviderDestinationId = "validate" | "purchases" | "bookings" | "statement";

export interface ProviderDestination {
  id: ProviderDestinationId;
  /** Path after the locale. */
  path: string;
}

const DESTINATIONS: readonly ProviderDestination[] = [
  { id: "validate", path: "/provider" },
  { id: "purchases", path: "/provider/purchases" },
  { id: "bookings", path: "/provider/bookings" },
  { id: "statement", path: "/provider/statement" },
];

/**
 * The panel's tabs: «Estado» for a Dueño only; «Reservas» when the business takes bookings or its
 * lists still show some, with bookings off.
 */
export function providerDestinations(access: {
  role: "owner" | "cashier";
  takesBookings: boolean;
  hasBookings: boolean;
}): readonly ProviderDestination[] {
  return DESTINATIONS.filter((destination) => {
    if (destination.id === "statement") return access.role === "owner";
    if (destination.id === "bookings") return access.takesBookings || access.hasBookings;
    return true;
  });
}

/**
 * The place a portal path belongs to; the welcome, the result pages and their forms belong to
 * Validar (spec 041 FR-026).
 */
export function currentProviderDestination(pathname: string): ProviderDestinationId | null {
  const path = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/";
  if (path === "/provider" || path === "/provider/welcome" || path.startsWith("/provider/validate"))
    return "validate";
  if (path === "/provider/purchases" || path.startsWith("/provider/purchases/")) return "purchases";
  if (path === "/provider/bookings" || path.startsWith("/provider/bookings/")) return "bookings";
  if (path === "/provider/statement" || path.startsWith("/provider/statement/")) return "statement";
  return null;
}
