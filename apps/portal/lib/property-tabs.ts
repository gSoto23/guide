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

/** Where each tab opens; «Calendario» is the calendar filtered to the house. */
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

/** The tab a property path belongs to; the house-data page sits under Resumen. */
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

/**
 * Spec 035 FR-017: where the tab row scrolls so the current tab sits in the middle, kept inside
 * the row's scroll range.
 */
export function centredScroll(
  item: { left: number; width: number },
  row: { width: number; scrollWidth: number },
): number {
  const max = Math.max(0, row.scrollWidth - row.width);
  const target = item.left - (row.width - item.width) / 2;
  return Math.min(max, Math.max(0, Math.round(target)));
}

/** Which edges of the tab row hide more tabs, for the edge fades (spec 035 FR-017). */
export function hiddenEdges(row: {
  scrollLeft: number;
  width: number;
  scrollWidth: number;
}): "none" | "start" | "end" | "both" {
  const start = row.scrollLeft > 1;
  const end = row.scrollLeft + row.width < row.scrollWidth - 1;
  return start && end ? "both" : start ? "start" : end ? "end" : "none";
}
