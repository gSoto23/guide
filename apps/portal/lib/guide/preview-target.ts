/**
 * What a click on a link inside the preview's guest page does (spec 032c R1):
 * - a block's page opens that block in the preview, and the home link goes back home; both may
 *   switch the language (the bar's language menu);
 * - Google Maps, Waze, Uber and WhatsApp open in a new tab, as for a guest;
 * - everything else does nothing: Benefits, Extras, emergency, documents, phone links.
 */
export type PreviewTarget =
  | { kind: "home"; language: string }
  | { kind: "section"; language: string; sectionId: string }
  | { kind: "external" }
  | { kind: "inert" };

const GUIDE_PATH =
  /^\/g\/[^/]+\/([a-z]{2})(?:\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))?\/?$/;

/** The exact hosts the guest page links to (#104 audit N1: no suffix matches). */
const EXTERNAL_HOSTS = new Set(["www.google.com", "waze.com", "m.uber.com", "wa.me"]);

export function previewTarget(href: string): PreviewTarget {
  let url: URL;
  try {
    url = new URL(href, "https://preview.invalid");
  } catch {
    return { kind: "inert" };
  }
  if (url.origin === "https://preview.invalid") {
    const match = GUIDE_PATH.exec(url.pathname);
    if (!match) return { kind: "inert" };
    const [, language, sectionId] = match;
    return sectionId
      ? { kind: "section", language: language!, sectionId }
      : { kind: "home", language: language! };
  }
  if (url.protocol !== "https:") return { kind: "inert" };
  if (!EXTERNAL_HOSTS.has(url.hostname)) return { kind: "inert" };
  // A Google link opens only Maps, never another Google page.
  if (url.hostname === "www.google.com" && !url.pathname.startsWith("/maps/")) {
    return { kind: "inert" };
  }
  return { kind: "external" };
}
