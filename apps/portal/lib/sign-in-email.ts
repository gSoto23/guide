"use client";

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
  /^\/(es|en)\/(invite\/[A-Za-z0-9_-]{43}|admin(\/[a-z]+)?|provider(\/(welcome|purchases|statement(\/history)?|validate\/[A-Za-z0-9-]{1,40}(\/(purchase|redeem))?|bookings(\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|link\/[A-Za-z0-9_-]{43}))?))?)$/;

/**
 * Where to go after signing in: an invitation link (FR-020), an admin page, where an invited
 * administrator starts (039), a provider panel page (029) or a booking and its WhatsApp link (030).
 */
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

/** A provider panel page, which only a sign-in from the provider page should return to. */
export function isProviderReturnPath(path: string): boolean {
  return RETURN_PATH.test(path) && /^\/(es|en)\/provider(\/|$)/.test(path);
}

/**
 * The host sign-in keeps an invitation link but drops a panel page that this tab visited before
 * (the panel's gate remembers it), so a host or staff member lands on their own portal.
 */
export function forgetProviderReturnTo(): void {
  const path = readReturnTo();
  if (path && isProviderReturnPath(path)) forgetReturnTo();
}

/**
 * Tells the sign-up hook which sign-in page this is (spec 029 FR-003, tasks F5): on submit, the API
 * sets the HttpOnly mark for the provider page and clears it for the host page. Best effort: if the
 * call fails, a new account gets a host workspace, which the person can ignore.
 */
export async function markSignInEntry(entry: "host" | "provider"): Promise<void> {
  try {
    await fetch("/api/v1/sign-in-entry", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entry }),
    });
  } catch {
    // Offline: the code request that follows fails and says so.
  }
}
