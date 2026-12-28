/**
 * Reads a pin from what a host pastes in «Pegar enlace» (spec 026, FR-021, research R9): plain
 * coordinates, a Google Maps link or a Waze link. Pure text reading: no request, no billed call.
 * Short links (`maps.app.goo.gl`, `goo.gl/maps`) are resolved by the API with one manual
 * redirect, and the target is read here again.
 */
export interface ReadPin {
  latitude: number;
  longitude: number;
  source: "coordinates" | "google" | "waze";
}

const NUMBER = String.raw`-?\d{1,3}(?:\.\d+)?`;
// A comma with any spaces around it, or spaces alone, between the two numbers.
const PAIR = new RegExp(String.raw`^\s*(${NUMBER})(?:\s*,\s*|\s+)(${NUMBER})\s*$`);

function valid(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180 &&
    !(latitude === 0 && longitude === 0)
  );
}

function pair(text: string | null | undefined, source: ReadPin["source"]): ReadPin | null {
  const match = text ? PAIR.exec(text) : null;
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  return valid(latitude, longitude) ? { latitude, longitude, source } : null;
}

function isGoogleMapsHost(host: string): boolean {
  return /^(www\.|maps\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host);
}

function isWazeHost(host: string): boolean {
  return host === "waze.com" || host === "www.waze.com" || host === "ul.waze.com";
}

function parseUrl(text: string): URL | null {
  try {
    const url = new URL(text.trim());
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** True for the short Google Maps links the API may resolve with one redirect. */
export function isShortMapLink(text: string): boolean {
  const url = parseUrl(text);
  if (!url || url.username || url.password || url.port) return false;
  return (
    url.hostname === "maps.app.goo.gl" ||
    (url.hostname === "goo.gl" && url.pathname.startsWith("/maps/"))
  );
}

/** A malformed escape (`%E0%A4%A`) means the link isn't understood, never a thrown error. */
function safeDecode(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

/**
 * Spec 044 FR-B05: a Google Maps link that names a place but carries no point (a place name, a
 * search, or only a `ftid`), so it can't be read without a billed lookup. The host is told to tap
 * the map instead. Call it on a link `readMapLink` could not read.
 */
export function isGoogleLinkWithoutPoint(text: string): boolean {
  const url = parseUrl(text);
  if (!url || !isGoogleMapsHost(url.hostname)) return false;
  // A malformed link is not understood at all.
  if (safeDecode(url.pathname + url.search) === null) return false;
  return url.pathname.startsWith("/maps") || url.hostname.startsWith("maps.");
}

/** The pin in the pasted text, or null when it is not understood. */
export function readMapLink(text: string): ReadPin | null {
  const plain = pair(text, "coordinates");
  if (plain) return plain;
  const url = parseUrl(text);
  if (!url) return null;
  if (isGoogleMapsHost(url.hostname)) {
    const decoded = safeDecode(url.pathname + url.search);
    if (decoded === null) return null;
    // The place's own pin (`!3d…!4d…`) beats a search query, which beats the map's center.
    const pins = [...decoded.matchAll(new RegExp(String.raw`!3d(${NUMBER})!4d(${NUMBER})`, "g"))];
    const last = pins.at(-1);
    if (last) return pair(`${last[1]},${last[2]}`, "google");
    const query =
      pair(url.searchParams.get("q"), "google") ?? pair(url.searchParams.get("query"), "google");
    if (query) return query;
    const center = new RegExp(String.raw`@(${NUMBER}),(${NUMBER})`).exec(url.pathname);
    return center ? pair(`${center[1]},${center[2]}`, "google") : null;
  }
  if (isWazeHost(url.hostname)) {
    return pair(url.searchParams.get("ll"), "waze") ?? pair(url.searchParams.get("latlng"), "waze");
  }
  return null;
}
