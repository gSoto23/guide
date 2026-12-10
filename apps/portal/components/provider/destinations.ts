/**
 * The provider panel's places (spec 029 FR-001, UI plan §4.1): Validar is the default; Estado,
 * with the amount owed, is the Dueño's only (founder decision, 2026-12-10); Reservas joins with
 * spec 030.
 */
export type ProviderDestinationId = "validate" | "purchases" | "statement";

export interface ProviderDestination {
  id: ProviderDestinationId;
  /** Path after the locale. */
  path: string;
}

const DESTINATIONS: readonly ProviderDestination[] = [
  { id: "validate", path: "/provider" },
  { id: "purchases", path: "/provider/purchases" },
  { id: "statement", path: "/provider/statement" },
];

/** The places an access of this role sees in the panel. */
export function providerDestinations(role: "owner" | "cashier"): readonly ProviderDestination[] {
  return role === "owner"
    ? DESTINATIONS
    : DESTINATIONS.filter((destination) => destination.id !== "statement");
}

/** The place a portal path belongs to; the result pages and their forms belong to Validar. */
export function currentProviderDestination(pathname: string): ProviderDestinationId | null {
  const path = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/";
  if (path === "/provider" || path.startsWith("/provider/validate")) return "validate";
  if (path === "/provider/purchases" || path.startsWith("/provider/purchases/")) return "purchases";
  if (path === "/provider/statement" || path.startsWith("/provider/statement/")) return "statement";
  return null;
}
