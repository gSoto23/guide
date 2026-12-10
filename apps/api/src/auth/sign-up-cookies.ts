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
 * Whether the sign-up started on the provider sign-in page (spec 029 FR-003). The sign-in form sets
 * this HttpOnly cookie for /api/auth through `POST v1/sign-in-entry` when it is submitted, and the
 * host form clears it the same way; it rides the email code and the Google callback like the
 * invitation's. It only spares the new account a host workspace, so a forged one costs its sender
 * nothing but their own workspace, which the host portal still offers to create.
 */
export function startedAtProviderSignIn(headers: Headers | undefined): boolean {
  return cookieValue(headers, PROVIDER_SIGN_IN_COOKIE) === "1";
}

/** Longer than the emailed code lasts (10 minutes), so the mark outlives the verify page. */
const PROVIDER_MARK_SECONDS = 15 * 60;

/** Sets the mark (`true`) or clears it: on the host form, and once the sign-in it rode on is done. */
export function providerSignInCookie(mark: boolean, secure: boolean): string {
  return [
    `${PROVIDER_SIGN_IN_COOKIE}=${mark ? "1" : ""}`,
    "Path=/api/auth",
    `Max-Age=${mark ? PROVIDER_MARK_SECONDS : 0}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}
