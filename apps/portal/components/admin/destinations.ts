/**
 * The admin portal's destinations (spec 027 FR-007, spec 033 FR-029, spec 039, UI plan §4.2), in the plan's
 * order. Resumen, Comercios and Compras sit in the phone's bottom bar next to «Más»; the rest live
 * under «Más» there, and all show in the wide-screen sidebar, under «Red», «Dinero» and «Personas»
 * after Resumen (spec 039, drawing 01).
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

export type AdminGroupId = "network" | "money" | "people";

export interface AdminDestination {
  id: AdminDestinationId;
  /** Path after the locale. */
  path: string;
  /** Shown in the phone's bottom bar; otherwise under «Más». */
  inBar: boolean;
  /** The sidebar's group; Resumen has none. */
  group: AdminGroupId | null;
}

export const ADMIN_DESTINATIONS: readonly AdminDestination[] = [
  { id: "summary", path: "/admin", inBar: true, group: null },
  { id: "businesses", path: "/admin/businesses", inBar: true, group: "network" },
  { id: "souvenirs", path: "/admin/souvenirs", inBar: false, group: "network" },
  { id: "purchases", path: "/admin/purchases", inBar: true, group: "network" },
  { id: "collections", path: "/admin/collections", inBar: false, group: "money" },
  { id: "payouts", path: "/admin/payouts", inBar: false, group: "money" },
  { id: "accounts", path: "/admin/accounts", inBar: false, group: "people" },
  // Spec 039 «Usuarios»: every administrator sees it; only the master changes it.
  { id: "users", path: "/admin/users", inBar: false, group: "people" },
];

export const ADMIN_GROUPS: readonly AdminGroupId[] = ["network", "money", "people"];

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
