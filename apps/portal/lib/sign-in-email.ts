"use client";

import type { ProviderSignInCookie } from "@guidesk/contracts";

/**
 * The email being verified lives in this tab's sessionStorage, never in the URL, so it doesn't
 * end up in browser history or edge and server logs (SEC-20, security review T103).
 */
const KEY = "guidesk.signInEmail";

export function rememberSignInEmail(email: string): void {
  try {
    sessionStorage.setItem(KEY, email);
  } catch {
    // Storage can be unavailable (private mode); the verify page then asks to start again.
  }
}

export function readSignInEmail(): string {
  try {
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function forgetSignInEmail(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clean up.
  }
}

const RETURN_KEY = "guidesk.returnTo";
/**
 * Only an invitation page or a provider panel page of this portal (spec 029: a guest's QR opens
 * the result page): never an arbitrary URL, so no open redirect.
 */
const RETURN_PATH =
  /^\/(es|en)\/(invite\/[A-Za-z0-9_-]{43}|provider(\/(welcome|purchases|statement(\/history)?|validate\/[A-Za-z0-9-]{1,40}(\/(purchase|redeem))?))?)$/;

/** Where to go after signing in: an invitation link (FR-020) or a provider panel page (029). */
export function rememberReturnTo(path: string): void {
  if (!RETURN_PATH.test(path)) return;
  try {
    sessionStorage.setItem(RETURN_KEY, path);
  } catch {
    // Without storage the user lands on onboarding and can reopen the link.
  }
}

export function readReturnTo(): string | null {
  try {
    const path = sessionStorage.getItem(RETURN_KEY);
    return path && RETURN_PATH.test(path) ? path : null;
  } catch {
    return null;
  }
}

export function forgetReturnTo(): void {
  try {
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // Nothing to clean up.
  }
}

/** Typed against the contracts value instead of importing it, so zod stays out of this bundle. */
const PROVIDER_SIGN_IN_COOKIE: ProviderSignInCookie = "guidesk.provider";
/** Longer than the emailed code lasts (10 minutes), so the mark outlives the verify page. */
const PROVIDER_MARK_SECONDS = 15 * 60;

/**
 * The cookie that tells the sign-up hook where a sign-in started: set on the provider page so an
 * account created from it gets no host workspace (spec 029 FR-003), cleared on the host page.
 * Only /api/auth receives it, and it carries nothing about the person.
 */
export function signInEntryCookie(variant: "host" | "provider", secure: boolean): string {
  return [
    variant === "provider" ? `${PROVIDER_SIGN_IN_COOKIE}=1` : `${PROVIDER_SIGN_IN_COOKIE}=`,
    "Path=/api/auth",
    `Max-Age=${variant === "provider" ? PROVIDER_MARK_SECONDS : 0}`,
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export function rememberSignInEntry(variant: "host" | "provider"): void {
  document.cookie = signInEntryCookie(variant, location.protocol === "https:");
}
