/**
 * The provider panel's places (spec 029 FR-001, UI plan §4.1): Validar is the default; Reservas
 * joins with spec 030.
 */
export type ProviderDestinationId = "validate" | "purchases" | "statement";

export interface ProviderDestination {
  id: ProviderDestinationId;
  /** Path after the locale. */
  path: string;
}

export const PROVIDER_DESTINATIONS: readonly ProviderDestination[] = [
  { id: "validate", path: "/provider" },
  { id: "purchases", path: "/provider/purchases" },
  { id: "statement", path: "/provider/statement" },
];

/** The place a portal path belongs to; the result pages and their forms belong to Validar. */
export function currentProviderDestination(pathname: string): ProviderDestinationId | null {
  const path = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/";
  if (path === "/provider" || path.startsWith("/provider/validate")) return "validate";
  if (path === "/provider/purchases" || path.startsWith("/provider/purchases/")) return "purchases";
  if (path === "/provider/statement" || path.startsWith("/provider/statement/")) return "statement";
  return null;
}
