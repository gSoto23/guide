/**
 * The admin portal's destinations (spec 027 FR-007, spec 033 FR-029, spec 039, UI plan §4.2), in the plan's
 * order. Resumen, Comercios and Compras sit in the phone's bottom bar next to «Más»; the rest live
 * under «Más» there, and all show in the wide-screen sidebar.
 */
export type AdminDestinationId =
  | "summary"
  | "businesses"
  | "souvenirs"
  | "purchases"
  | "collections"
  | "payouts"
  | "accounts"
  | "users";

export interface AdminDestination {
  id: AdminDestinationId;
  /** Path after the locale. */
  path: string;
  /** Shown in the phone's bottom bar; otherwise under «Más». */
  inBar: boolean;
}

export const ADMIN_DESTINATIONS: readonly AdminDestination[] = [
  { id: "summary", path: "/admin", inBar: true },
  { id: "businesses", path: "/admin/businesses", inBar: true },
  { id: "souvenirs", path: "/admin/souvenirs", inBar: false },
  { id: "purchases", path: "/admin/purchases", inBar: true },
  { id: "collections", path: "/admin/collections", inBar: false },
  { id: "payouts", path: "/admin/payouts", inBar: false },
  { id: "accounts", path: "/admin/accounts", inBar: false },
  // Spec 039 «Usuarios»: every administrator sees it; only the master changes it.
  { id: "users", path: "/admin/users", inBar: false },
];

export const ADMIN_MORE_DESTINATIONS: readonly AdminDestinationId[] = ADMIN_DESTINATIONS.filter(
  (destination) => !destination.inBar,
).map((destination) => destination.id);

/** The admin destination a portal path belongs to, or null. Resumen is `/admin` itself. */
export function currentAdminDestination(pathname: string): AdminDestinationId | null {
  const path = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/";
  if (path === "/admin" || path === "/admin/") return "summary";
  const found = ADMIN_DESTINATIONS.find(
    (destination) =>
      destination.id !== "summary" &&
      (path === destination.path || path.startsWith(`${destination.path}/`)),
  );
  return found?.id ?? null;
}
