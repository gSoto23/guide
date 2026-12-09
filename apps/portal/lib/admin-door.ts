import { routing } from "../i18n/routing";

const ADMIN_PATH = new RegExp(`^/(${routing.locales.join("|")})/admin(/|$)`);

/** How long the server waits for the API before leaving the page to the browser gate. */
const CHECK_TIMEOUT_MS = 3_000;

/**
 * The locale of an admin page path (`/es/admin`, `/en/admin/businesses/…`), or null for any other
 * path.
 */
export function adminPathLocale(pathname: string): string | null {
  return ADMIN_PATH.exec(pathname)?.[1] ?? null;
}

/**
 * Spec 027 research R2 (follow-up F4): whether an admin page should answer 404 from the server,
 * as an unknown path does, because the caller is signed out or not staff. It asks the API through
 * the portal's public origin, the way the browser does (in AWS the API is reached only through
 * CloudFront). The API stays the guard: any other answer (staff, a passkey to confirm, an error, a
 * timeout, no origin configured) leaves the page to the browser gate.
 */
export async function hideAdminPage(
  cookie: string | null,
  origin: string | undefined,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  if (!origin) return false;
  try {
    const response = await fetcher(new URL("/api/v1/admin/me", origin), {
      headers: { accept: "application/json", ...(cookie ? { cookie } : {}) },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    if (response.status !== 401 && response.status !== 404) return false;
    if (!response.headers.get("content-type")?.includes("json")) return false;
    const problem = (await response.json()) as { code?: unknown };
    return problem.code === "unauthenticated" || problem.code === "not_found";
  } catch {
    return false;
  }
}
