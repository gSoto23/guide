import type { MeResponse } from "@guidesk/contracts";

type Account = Pick<MeResponse, "memberships" | "isStaff" | "hasProviderAccess">;

/**
 * Where /start sends a signed-in person first (spec 041 FR-010). Anyone with a workspace stays in
 * the host portal, staff included. With no workspace: Guidesk staff go to Administración, a
 * business access to its panel (spec 029 FR-003), and staff who are also a business access to
 * Administración, their main job. Anyone else lands on Inicio, which offers to create a workspace.
 */
export function startTarget(account: Account): "host" | "admin" | "provider" | "empty" {
  if (account.memberships.length > 0) return "host";
  if (account.isStaff) return "admin";
  if (account.hasProviderAccess) return "provider";
  return "empty";
}

/** The path a /start target opens; `host` decides later, once it knows about onboarding. */
export function noWorkspacePath(locale: string, target: "admin" | "provider" | "empty"): string {
  if (target === "admin") return `/${locale}/admin`;
  if (target === "provider") return `/${locale}/provider`;
  return `/${locale}/home`;
}

/**
 * The host portal pages that work with no workspace (spec 041 FR-012): the person's own, and /start,
 * which sends them on.
 */
const WITHOUT_WORKSPACE = [
  "/start",
  "/settings",
  "/settings/account",
  "/settings/security",
  "/settings/security-log",
];

/** Whether a host portal page needs a workspace; with none it shows the empty state instead. */
export function needsWorkspace(pathname: string): boolean {
  const path = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "").replace(/\/$/, "") || "/";
  return !WITHOUT_WORKSPACE.includes(path);
}
