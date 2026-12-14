/** The tabs of a property's pages, in order (spec 032a FR-014, C10). */
export const PROPERTY_TABS = [
  "summary",
  "guide",
  "preview",
  "stays",
  "extras",
  "share",
  "settings",
] as const;
export type PropertyTab = (typeof PROPERTY_TABS)[number];

/** Where each tab opens; «Estadías» is the calendar filtered to the house. */
export function propertyTabHref(locale: string, propertyId: string, tab: PropertyTab): string {
  const base = `/${locale}/properties/${propertyId}`;
  switch (tab) {
    case "summary":
      return base;
    case "guide":
      return `${base}/guide`;
    case "preview":
      return `${base}/guide/preview`;
    case "stays":
      return `/${locale}/calendar?propertyId=${encodeURIComponent(propertyId)}`;
    case "extras":
      return `${base}/extras`;
    case "share":
      return `${base}/share`;
    case "settings":
      return `${base}/settings`;
  }
}

/** The tab a property path belongs to; the house-data and analytics pages sit under Resumen. */
export function currentPropertyTab(pathname: string, propertyId: string): PropertyTab {
  const marker = `/properties/${propertyId}`;
  const at = pathname.indexOf(marker);
  const rest = at === -1 ? "" : pathname.slice(at + marker.length);
  if (rest.startsWith("/guide/preview")) return "preview";
  if (rest.startsWith("/guide")) return "guide";
  if (rest.startsWith("/extras")) return "extras";
  if (rest.startsWith("/share")) return "share";
  if (rest.startsWith("/settings")) return "settings";
  return "summary";
}
