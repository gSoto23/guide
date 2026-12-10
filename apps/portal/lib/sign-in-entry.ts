import type { ProviderSignInCookie } from "@guidesk/contracts";

/** Typed against the contracts value instead of importing it, so zod stays out of the proxy. */
const PROVIDER_SIGN_IN_COOKIE: ProviderSignInCookie = "guidesk.provider";
/** Longer than the emailed code lasts (10 minutes), so the mark outlives the verify page. */
const PROVIDER_MARK_SECONDS = 15 * 60;
const PROVIDER_SIGN_IN = /^\/(es|en)\/provider\/sign-in$/;
const HOST_SIGN_IN = /^\/(es|en)\/sign-in$/;

/**
 * Which sign-in page the person is on, for the sign-up hook only (spec 029 FR-003): the provider
 * page sets the mark, so an account created from it gets no host workspace, and the host page
 * clears it. HttpOnly and sent to /api/auth alone; it carries nothing about the person, and the
 * API clears it once the sign-in it rode on completes. Null for every other page.
 */
export function signInEntryCookie(pathname: string, https: boolean): string | null {
  const provider = PROVIDER_SIGN_IN.test(pathname);
  if (!provider && !HOST_SIGN_IN.test(pathname)) return null;
  return [
    `${PROVIDER_SIGN_IN_COOKIE}=${provider ? "1" : ""}`,
    "Path=/api/auth",
    `Max-Age=${provider ? PROVIDER_MARK_SECONDS : 0}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(https ? ["Secure"] : []),
  ].join("; ");
}
