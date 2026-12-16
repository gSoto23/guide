/**
 * The map apps' marks under the guide's map (spec 036b GH-3; V2b-3 = B, founder, 2026-12-15;
 * ADR-0011 amendment of that day). One slot per app. A filled slot holds its owner's official
 * file's viewBox and shapes, unchanged; the file sits byte for byte in `assets/maps/`, and a test
 * compares the two and checks the file holds only shapes. The founder obtains each file and
 * accepts its owner's terms. An empty slot (no file yet, or its owner objected: Uber's use has no
 * Brand Desk approval) draws nothing, and the button shows the app's name instead, so a swap or a
 * removal is one file and one entry here.
 */
export type MapBrand = "google" | "waze" | "uber";

export interface MapMarkData {
  /** The official file's name in `assets/maps/`. */
  file: string;
  viewBox: string;
  /** Each shape's path data and fill, in the file's order. */
  paths: readonly { d: string; fill: string }[];
}

export const MAP_MARKS: Record<MapBrand, MapMarkData | null> = {
  google: null,
  waze: null,
  uber: null,
};
