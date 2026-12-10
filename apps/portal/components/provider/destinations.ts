/**
 * The provider panel's places (spec 029 FR-001, UI plan §4.1): Validar is the default; Reservas
 * shows for a business that takes bookings (spec 030 FR-010).
 */
export type ProviderDestinationId = "validate" | "purchases" | "bookings" | "statement";

export interface ProviderDestination {
  id: ProviderDestinationId;
  /** Path after the locale. */
  path: string;
}

const PROVIDER_DESTINATIONS: readonly ProviderDestination[] = [
  { id: "validate", path: "/provider" },
  { id: "purchases", path: "/provider/purchases" },
  { id: "bookings", path: "/provider/bookings" },
  { id: "statement", path: "/provider/statement" },
];

/** The panel's tabs: «Reservas» only when the business takes bookings. */
export function providerDestinations(takesBookings: boolean): readonly ProviderDestination[] {
  return PROVIDER_DESTINATIONS.filter(
    (destination) => takesBookings || destination.id !== "bookings",
  );
}

/** The place a portal path belongs to; the result pages and their forms belong to Validar. */
export function currentProviderDestination(pathname: string): ProviderDestinationId | null {
  const path = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/";
  if (path === "/provider" || path.startsWith("/provider/validate")) return "validate";
  if (path === "/provider/purchases" || path.startsWith("/provider/purchases/")) return "purchases";
  if (path === "/provider/bookings" || path.startsWith("/provider/bookings/")) return "bookings";
  if (path === "/provider/statement" || path.startsWith("/provider/statement/")) return "statement";
  return null;
}
