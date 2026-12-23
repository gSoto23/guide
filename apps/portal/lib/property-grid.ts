import type { PropertySummary } from "@guidesk/contracts";

/** Lowercase without accents, so «Sámara» matches «samara» (spec 032a FR-011). */
export function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** A guide is unfinished until it is published (FR-010). */
export function guideUnfinished(item: Pick<PropertySummary, "guide">): boolean {
  return item.guide?.status !== "published";
}

/**
 * How many house photos load at once on Propiedades (spec 042 FR-013): the ones on the first
 * screen. The rest load only as they near the screen. The server can't see the window, so it goes
 * by the device the browser says it is, and takes the count those windows show whole:
 * - a phone (360 to 430 px wide) shows the first photo whole and the second whole or its top;
 * - a computer from 1280 px shows two rows of two (1280 × 800, 1366 × 768). From 1440 px the grid
 *   has three columns and shows nine; the five after the first four load once the page is laid out.
 *   At 1024 × 768 the grid has one column beside the plan card and shows two, so two photos below
 *   the edge load at once.
 */
export const FIRST_SCREEN_PHOTOS = { phone: 2, computer: 4 } as const;

/**
 * The count for the request's device: its `Sec-CH-UA-Mobile` hint where the browser sends one,
 * else "Mobi" in its user agent. With neither, the phone's count, the smaller one.
 */
export function firstScreenPhotos(mobileHint: string | null, userAgent: string | null): number {
  if (mobileHint === "?0") return FIRST_SCREEN_PHOTOS.computer;
  if (mobileHint === "?1" || !userAgent) return FIRST_SCREEN_PHOTOS.phone;
  return /Mobi/.test(userAgent) ? FIRST_SCREEN_PHOTOS.phone : FIRST_SCREEN_PHOTOS.computer;
}

/**
 * A card's photo: on the first screen it loads at once, and the first photo there at high
 * priority, since it is the page's largest element; past it, only as it nears the screen.
 */
export type PhotoLoading = "first" | "now" | "later";

export function photoLoading(
  index: number,
  firstPhoto: number,
  onFirstScreen: number,
): PhotoLoading {
  if (index >= onFirstScreen) return "later";
  return index === firstPhoto ? "first" : "now";
}

export type GridFilter = "all" | "unfinished";

/** The cards a search and a chip leave: the search reads the name and the zone. */
export function filterProperties<T extends Pick<PropertySummary, "name" | "zone" | "guide">>(
  items: readonly T[],
  query: string,
  filter: GridFilter,
): T[] {
  const needle = foldText(query.trim());
  return items.filter(
    (item) =>
      (filter === "all" || guideUnfinished(item)) &&
      (!needle || foldText(`${item.name} ${item.zone ?? ""}`).includes(needle)),
  );
}
