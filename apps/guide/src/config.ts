/**
 * Guest app settings (feature 004 research R2, R3). Locally from the repository's .env; in AWS
 * from the function's environment. Nothing here is a secret.
 */
export interface GuideConfig {
  /** Where server-side rendering fetches guide data (the API, or the guide origin in AWS). */
  apiUrl: string;
  /** Origins that serve media (signed URLs), allowed by the CSP. */
  mediaOrigins: readonly string[];
  /** True on HTTPS deployments: HSTS. */
  secure: boolean;
  /** Fixture guide for Lighthouse CI only; never set in AWS (research R19). */
  fixtures: boolean;
  /** Sent to the API so it accepts the renderer's direct calls in AWS (feature 002 research R7). */
  edgeSecret: string | null;
  /** Feature 014: the portal's origin, where the privacy policy lives. */
  portalUrl: string;
  guideUrl: string | null;
  /** Spec 026: the stage's Google Maps key for the map frame; null draws no frame (FR-027). */
  mapsKey: string | null;
}

/** An empty value or the infra placeholder `unset` means no key (spec 026, research R6). */
function mapsKeyOf(value: string | undefined): string | null {
  const key = value?.trim();
  return key && key !== "unset" ? key : null;
}

function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): GuideConfig {
  const apiUrl = env.GUIDE_API_URL ?? env.API_URL ?? "http://localhost:4000";
  return {
    apiUrl: apiUrl.replace(/\/$/, ""),
    // In local mode the API signs media on the portal's origin (`/api/v1/local-media`), so the
    // portal origin is the media origin there; AWS lists the media bucket's global and regional
    // hosts in GUIDE_MEDIA_ORIGINS (space-separated, infra/storage.ts `bucketOrigins`).
    mediaOrigins: (env.GUIDE_MEDIA_ORIGINS ?? env.LOCAL_MEDIA_URL ?? env.PORTAL_URL ?? apiUrl)
      .split(/\s+/)
      .map((url) => originOf(url))
      .filter((origin): origin is string => origin !== null),
    secure: (env.GUIDE_URL ?? "").startsWith("https://"),
    fixtures: env.GUIDE_FIXTURES === "true",
    edgeSecret: env.EDGE_SHARED_SECRET || null,
    portalUrl: originOf(env.PORTAL_URL) ?? "http://localhost:3000",
    // Feature 016: the guide's own origin, for absolute link-preview images.
    guideUrl: originOf(env.GUIDE_URL),
    mapsKey: mapsKeyOf(env.GOOGLE_MAPS_API_KEY),
  };
}
