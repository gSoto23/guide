import type { MeResponse, OnboardingResponse } from "@guidesk/contracts";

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

/** The path a /start target opens; `host` decides later, with `hostStart`. */
export function noWorkspacePath(locale: string, target: "admin" | "provider" | "empty"): string {
  if (target === "admin") return `/${locale}/admin`;
  if (target === "provider") return `/${locale}/provider`;
  return `/${locale}/home`;
}

/**
 * Where /start sends someone with a workspace (spec 041 FR-029): Inicio once they answered or
 * skipped onboarding, or when the workspace they land in already has a house that isn't removed (an
 * owner who never answered, a partner invited to it), with no answer saved for them; onboarding
 * otherwise. Both reads run at once, and an answer already given goes on without the houses. A
 * read that fails counts as no, so a failure keeps the old way: onboarding, never a blank screen.
 */
export async function hostStart(
  onboarding: Promise<Pick<OnboardingResponse, "answeredAt" | "skipped">>,
  hasHouse: Promise<boolean>,
): Promise<"home" | "onboarding"> {
  const house = hasHouse.catch(() => false);
  const answered = await onboarding.then(
    (answer) => answer.answeredAt !== null || answer.skipped,
    () => false,
  );
  return answered || (await house) ? "home" : "onboarding";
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
