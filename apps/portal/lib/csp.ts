/**
 * Nonce-based Content Security Policy without 'unsafe-inline' for scripts (SEC-11, security
 * review T103). Next.js reads the nonce from the request's CSP header and adds it to its own
 * scripts, so pages render dynamically. Development needs 'unsafe-eval' for React's tooling.
 */
export function contentSecurityPolicy(
  nonce: string,
  development: boolean,
  https = true,
  mediaOrigin: string | null = null,
  uploadOrigins: readonly string[] = [],
  picker = false,
  mapFrame = false,
): string {
  // Feature 016 (research R5): signed media URLs live on the media bucket's origin in AWS.
  const media = mediaOrigin ? ` ${mediaOrigin}` : "";
  // Feature 020 (G-01): browsers post files straight to the uploads bucket in AWS, a different
  // origin, so `connect-src` must name it or the upload is blocked before it leaves.
  const uploads = uploadOrigins.length > 0 ? ` ${uploadOrigins.join(" ")}` : "";
  // Spec 026 (research R10, ADR-0011): the Maps JavaScript API, on the pin picker routes only.
  const maps = picker ? ` ${MAPS_ORIGINS}` : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${maps}${development ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${development ? "'unsafe-inline'" : `'nonce-${nonce}'`}${picker ? " https://fonts.googleapis.com" : ""}`,
    `img-src 'self' data: blob:${media}${maps}`,
    `media-src 'self' blob:${media}`,
    `font-src 'self'${picker ? " https://fonts.gstatic.com" : ""}`,
    `connect-src 'self'${uploads}${maps}`,
    // Feature 006: the push service worker and the web app manifest (research R7).
    `worker-src 'self'${picker ? " blob:" : ""}`,
    "manifest-src 'self'",
    // Spec 032c R3: the guest page's Maps Embed frame inside the preview (ADR-0011), no scripts.
    ...(picker || mapFrame ? ["frame-src https://www.google.com"] : []),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

const MAPS_ORIGINS = "https://maps.googleapis.com https://maps.gstatic.com";

/**
 * The pages with the pin picker (spec 026, research R10): house data, «A mano» (spec 028
 * FR-008a), and the admin business pages, «Nuevo comercio» included (spec 027). Spec 032b removed
 * the add-from-listing page.
 */
export function isPickerPath(pathname: string): boolean {
  return /^(?:\/[a-z]{2})?\/(?:properties\/(?:[^/]+\/details|new\/blank)|admin\/businesses\/[^/]+)\/?$/.test(
    pathname,
  );
}

/**
 * The guide preview (spec 032c R3, ADR-0011): the guest page's «Cómo llegar» shows the Maps
 * Embed frame there, as guests see it. Only the frame: no Maps script origins.
 */
export function isMapFramePath(pathname: string): boolean {
  return /^(?:\/[a-z]{2})?\/properties\/[^/]+\/guide\/preview\/?$/.test(pathname);
}

/** The media origin from the stage, only as a valid https origin (feature 016). */
export function mediaOriginOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

/** The uploads bucket's origins from the stage (space-separated), only valid https origins. */
export function uploadOriginsOf(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(/[\s,]+/)
    .map((entry) => mediaOriginOf(entry))
    .filter((origin): origin is string => origin !== null);
}
