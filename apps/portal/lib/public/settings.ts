import { isEmail } from "../email";

/**
 * Stage settings for the public pages (feature 014 research R4). Read on the server at request
 * time; the pages render per request already (the locale layout reads the CSP nonce).
 */
export interface PublicSettings {
  /** Where people write about privacy and the terms; null hides the lines that need it. */
  contactEmail: string | null;
  /** Who is responsible; "Guidesk" until the legal entity exists (OQ-01). */
  companyName: string;
  /** The portal's public origin, for canonical URLs, alternates, and the sitemap. */
  portalUrl: string;
  /** Feature 023: a published example guide ("See an example guide"); null hides it. */
  demoGuideUrl: string | null;
}

const DEFAULT_COMPANY = "Guidesk";
const DEFAULT_PORTAL_URL = "http://localhost:3000";

function origin(value: string | undefined): string {
  if (!value) return DEFAULT_PORTAL_URL;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return DEFAULT_PORTAL_URL;
    return url.origin;
  } catch {
    return DEFAULT_PORTAL_URL;
  }
}

/** A full http(s) address, or null; only HTTPS outside a local machine. */
function guideLink(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol === "https:" || (local && url.protocol === "http:")) return url.href;
    return null;
  } catch {
    return null;
  }
}

/**
 * The example guide in the page's language (spec 042 FR-011): the guide reads `lang` on a stay
 * link or a house link; a language already in the link's path wins there.
 */
export function inLanguage(link: string, locale: string): string {
  const url = new URL(link);
  url.searchParams.set("lang", locale);
  return url.href;
}

export function publicSettings(
  env: Record<string, string | undefined> = process.env,
): PublicSettings {
  const email = env.CONTACT_EMAIL?.trim() ?? "";
  const company = env.COMPANY_NAME?.trim() ?? "";
  return {
    contactEmail: email && isEmail(email) ? email : null,
    companyName: company && company.length <= 120 ? company : DEFAULT_COMPANY,
    portalUrl: origin(env.PORTAL_URL),
    demoGuideUrl: guideLink(env.DEMO_GUIDE_URL),
  };
}
