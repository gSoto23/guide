/**
 * The service worker's routing rules (feature 004 contracts/guide-web.md, research R9), kept pure
 * so they can be tested without a browser. Personal guest API responses are never stored.
 */
export type Strategy = "page" | "static" | "media" | "network" | "navigate-other" | "ignore";

export function strategyFor(url: URL, mode: string, method: string, origin: string): Strategy {
  if (method !== "GET" || url.origin !== origin) return "ignore";
  const path = url.pathname;
  if (path.startsWith("/api/v1/guest/media/")) return "media";
  if (path.startsWith("/api/")) return "network";
  // Spec 036b FR-041: hashed icons are under /assets/; the old /icons/ names go to the network.
  if (path.startsWith("/assets/")) return "static";
  if (mode === "navigate")
    return /^\/g\/[a-z2-7]{26}\/(es|en)(\/|$)/.test(path) ? "page" : "navigate-other";
  return "ignore";
}

/**
 * What happens to a guide page's saved copies (spec 040 FR-H06). Pages are never cached on the
 * way, so the server says it: `keep` for a stay session's page, saved for offline reading;
 * `forget` for the house alone (no session, or the stay ended), which drops every saved page and
 * photo of that house. A missing guide (404) is forgotten too.
 */
export function offlineAction(
  status: number,
  type: string,
  marker: string | null,
): "keep" | "forget" | "none" {
  if (status === 404) return "forget";
  if (status !== 200 || (type !== "basic" && type !== "default")) return "none";
  return marker === "keep" || marker === "forget" ? marker : "none";
}

/** Media responses may be opaque (cross-origin redirects to signed URLs). */
export function storableMedia(status: number, type: string): boolean {
  return type === "opaque" || status === 200;
}

/**
 * Marks a saved page so the page script shows the offline banner with the saved time. The map
 * frame keeps its address as `data-src`, so it doesn't load and the placeholder under it shows
 * (spec 026 FR-006); the page script loads it once the device is back online.
 */
export function markOffline(html: string, savedAt: string): string {
  return html
    .replace('data-offline-at=""', `data-offline-at="${savedAt.replace(/[^0-9TZ:.-]/g, "")}"`)
    .replace(/(<iframe\b[^>]*?)\ssrc=/g, "$1 data-src=");
}

/** The guide a page or media URL belongs to, for removing a guide that is no longer available. */
export function guideOf(path: string): string | null {
  const page = /^\/g\/([a-z2-7]{26})(\/|$)/.exec(path);
  if (page) return page[1]!;
  const media = /^\/api\/v1\/guest\/media\/([a-z2-7]{26})\//.exec(path);
  return media ? media[1]! : null;
}
