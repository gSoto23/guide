import { PROVIDER_SIGN_IN_COOKIE } from "@guidesk/contracts";
import { INVITATION_COOKIE, isWellFormedToken } from "../tenancy/invitation-token.js";

function cookieValue(headers: Headers | undefined, name: string): string | null {
  const raw = headers?.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

/**
 * The invitation token from the `guidesk.invite` cookie, which the public invitation lookup sets
 * (FR-020). It rides every sign-up path to /api/auth, including the Google callback. The sign-up
 * hook trusts it only after checking it against a pending invitation for the same email.
 */
export function invitationTokenFrom(headers: Headers | undefined): string | null {
  const value = cookieValue(headers, INVITATION_COOKIE);
  return value !== null && isWellFormedToken(value) ? value : null;
}

/**
 * Whether the sign-up started on the provider sign-in page (spec 029 FR-003). The portal sets this
 * HttpOnly cookie for /api/auth when that page is served, and clears it on the host sign-in page;
 * it rides the email code and the Google callback like the invitation's. It only spares the new
 * account a host workspace, so a forged one costs its sender nothing but their own workspace, which
 * the host portal still offers to create.
 */
export function startedAtProviderSignIn(headers: Headers | undefined): boolean {
  return cookieValue(headers, PROVIDER_SIGN_IN_COOKIE) === "1";
}

/** Consumes the mark once a sign-in that carried it completes (its response sets the session). */
export function providerSignInCleared(secure: boolean): string {
  return [
    `${PROVIDER_SIGN_IN_COOKIE}=`,
    "Path=/api/auth",
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}
