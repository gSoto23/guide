/**
 * The portal's destinations (feature 015, contract portal-shell; spec 032a's final host menu).
 * Inicio, Propiedades and Calendario sit in the phone and tablet bottom bar next to More (four
 * columns keep every Spanish label whole at 320 px, research R13); the rest live under More there,
 * and all show in the wide-screen sidebar.
 */
export type DestinationId =
  | "home"
  | "properties"
  | "calendar"
  | "questions"
  | "extras"
  | "earnings"
  | "analytics"
  | "settings";

export interface Destination {
  id: DestinationId;
  /** Path after the locale. */
  path: string;
  /** Shown in the bottom bar; otherwise under More. */
  inBar: boolean;
  /** Owners and admins only: hidden from the invitado's menu (spec 031 FR-024). */
  managersOnly?: boolean;
  /** Kept in the menu during a Guidesk support access (spec 046 FR-C32, Q1). */
  supportOpen?: boolean;
}

/** One flat list in the menu's order (spec 032a FR-001, UI plan §4.4); labels are `workspace.nav.{id}`. */
export const DESTINATIONS: readonly Destination[] = [
  { id: "home", path: "/home", inBar: true },
  { id: "properties", path: "/properties", inBar: true, supportOpen: true },
  // Feature 018's calendar, labelled «Calendario» since spec 035 (V2a-1).
  { id: "calendar", path: "/calendar", inBar: true },
  { id: "questions", path: "/questions", inBar: false },
  { id: "extras", path: "/extras", inBar: false, supportOpen: true },
  // Spec 031: «Ganancias» (H12), the host's share of the network's purchases.
  { id: "earnings", path: "/earnings", inBar: false, managersOnly: true },
  { id: "analytics", path: "/analytics", inBar: false },
  { id: "settings", path: "/settings", inBar: false },
];

export const MORE_DESTINATIONS: readonly DestinationId[] = DESTINATIONS.filter(
  (destination) => !destination.inBar,
).map((destination) => destination.id);

function under(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`);
}

/** The destination a portal path belongs to, or null for pages outside the navigation. */
export function currentDestination(pathname: string): DestinationId | null {
  // Drop the locale prefix (`/es/extras` → `/extras`).
  const path = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/";
  if (under(path, "/home")) return "home";
  if (under(path, "/calendar")) return "calendar";
  if (under(path, "/properties")) return "properties";
  if (under(path, "/questions")) return "questions";
  if (under(path, "/extras")) return "extras";
  if (under(path, "/analytics")) return "analytics";
  if (under(path, "/earnings")) return "earnings";
  if (under(path, "/settings")) return "settings";
  return null;
}
