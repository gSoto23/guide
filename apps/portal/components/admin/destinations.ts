/**
 * The admin portal's destinations (spec 027 FR-007, UI plan §4.2). Spec 027 built Comercios,
 * Souvenirs and Cuentas, and spec 031 adds Cobros and Pagos a hosts; Resumen and Compras join, in
 * the plan's order, with the specs that build them. Five fit the phone's bottom bar, so there is no
 * More list yet.
 */
export type AdminDestinationId =
  "businesses" | "souvenirs" | "collections" | "payouts" | "accounts";

export interface AdminDestination {
  id: AdminDestinationId;
  /** Path after the locale. */
  path: string;
}

export const ADMIN_DESTINATIONS: readonly AdminDestination[] = [
  { id: "businesses", path: "/admin/businesses" },
  { id: "souvenirs", path: "/admin/souvenirs" },
  { id: "collections", path: "/admin/collections" },
  { id: "payouts", path: "/admin/payouts" },
  { id: "accounts", path: "/admin/accounts" },
];

/** The admin destination a portal path belongs to, or null. */
export function currentAdminDestination(pathname: string): AdminDestinationId | null {
  const path = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/";
  const found = ADMIN_DESTINATIONS.find(
    (destination) => path === destination.path || path.startsWith(`${destination.path}/`),
  );
  return found?.id ?? null;
}
