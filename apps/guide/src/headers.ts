import type { GuideConfig } from "./config.js";

/**
 * Security and cache headers for every guest app response (feature 004 research R9, R15, SEC-02,
 * SEC-11). There is no inline script or style anywhere, so `'self'` is stricter than a nonce and
 * works with HTML cached by the CDN.
 */
export const CACHE = {
  unavailable: "public, max-age=0, s-maxage=60",
  /**
   * Every guide page and redirect: what it shows depends on the guest's session, so no shared
   * cache may keep it (spec 040 FR-H06; it replaced R9's minute at the CDN).
   */
  private: "private, no-store",
  noStore: "no-store",
  immutable: "public, max-age=31536000, immutable",
  day: "public, max-age=86400",
  hour: "public, max-age=0, s-maxage=3600",
  revalidate: "no-cache",
} as const;

/**
 * The policy for one response. `mapFrame` adds `frame-src https://www.google.com`, only for the
 * home when it draws the map (spec 026, research R6); every other response allows no frame.
 */
export function contentSecurityPolicy(
  config: GuideConfig,
  options: { mapFrame?: boolean; whatsAppForm?: boolean } = {},
): string {
  const media = config.mediaOrigins.map((origin) => ` ${origin}`).join("");
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    `img-src 'self' data:${media}`,
    `media-src 'self'${media}`,
    // The service worker re-fetches photos with `fetch()`, which its own policy (sent with /sw.js)
    // checks against connect-src, redirect to the bucket included: without the media hosts here,
    // every page the worker controls showed no photo (031b T034 recheck, 2026-12-15).
    `connect-src 'self'${media}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "font-src 'self'",
    "base-uri 'none'",
    // Spec 030 (research D3): the booking form's post answers with a redirect to `wa.me`, which
    // goes on to api.whatsapp.com; only pages with that form allow them.
    options.whatsAppForm
      ? "form-action 'self' https://wa.me https://api.whatsapp.com"
      : "form-action 'self'",
    "frame-ancestors 'none'",
    ...(options.mapFrame ? ["frame-src https://www.google.com"] : []),
  ].join("; ");
}

/**
 * Spec 040 FR-I07: the TV's page and picture run no script at all. The pairing form posts to the
 * API on this origin, whose origin check needs the page's Origin; a `no-referrer` page sends
 * `Origin: null`, so only the page with that form sends the referrer to its own origin (as the
 * booking form does, research D16). Once paired, the page sends none.
 */
export function tvHeaders(config: GuideConfig, options: { form: boolean }): Record<string, string> {
  const media = config.mediaOrigins.map((origin) => ` ${origin}`).join("");
  return {
    "content-security-policy": [
      "default-src 'none'",
      "style-src 'self'",
      `img-src 'self'${media}`,
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
    "referrer-policy": options.form ? "same-origin" : "no-referrer",
  };
}

/**
 * Spec 030 (research D16): a page with the booking form. Its post must carry the page's origin for
 * the API's origin check, and a navigation from a `no-referrer` page sends `Origin: null`; so these
 * pages send the referrer to their own origin only. WhatsApp, Google and the media origin still get
 * none, and the form's redirect may go to WhatsApp.
 */
export function bookingFormHeaders(
  config: GuideConfig,
  options: { mapFrame?: boolean } = {},
): Record<string, string> {
  return {
    "content-security-policy": contentSecurityPolicy(config, { ...options, whatsAppForm: true }),
    "referrer-policy": "same-origin",
  };
}

export function securityHeaders(config: GuideConfig): Record<string, string> {
  return {
    "content-security-policy": contentSecurityPolicy(config),
    "x-robots-tag": "noindex, nofollow",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "cross-origin-opener-policy": "same-origin",
    "permissions-policy":
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), publickey-credentials-get=()",
    ...(config.secure
      ? { "strict-transport-security": "max-age=63072000; includeSubDomains; preload" }
      : {}),
  };
}
