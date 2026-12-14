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
