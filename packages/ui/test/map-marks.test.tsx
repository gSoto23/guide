import { existsSync, readdirSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MapMark } from "../src/brands/map-mark.js";
import { MAP_MARKS, type MapBrand } from "../src/brands/map-marks.js";

/**
 * Spec 036b T022 (V2b-3 = B): each map app's slot draws its owner's official file unchanged. The
 * files are the founder's, byte for byte in `assets/maps/`; an empty slot draws nothing.
 */
const FOLDER = new URL("../assets/maps/", import.meta.url);
const BRANDS = Object.keys(MAP_MARKS) as MapBrand[];
const filled = BRANDS.flatMap((brand) => {
  const mark = MAP_MARKS[brand];
  return mark ? [{ brand, mark, svg: readFileSync(new URL(mark.file, FOLDER), "utf8") }] : [];
});

/** Every value of one attribute, in document order. */
function attributeValues(svg: string, name: string): string[] {
  const values: string[] = [];
  const marker = ` ${name}="`;
  let at = svg.indexOf(marker);
  while (at !== -1) {
    const start = at + marker.length;
    const end = svg.indexOf('"', start);
    values.push(svg.slice(start, end));
    at = svg.indexOf(marker, end);
  }
  return values;
}

describe("the map apps' marks (spec 036b FR-040, ADR-0011 amendment 2026-12-15)", () => {
  it("has a slot for every official file in assets/maps, and a file for every filled slot", () => {
    const files = existsSync(FOLDER)
      ? readdirSync(FOLDER).filter((name) => name.endsWith(".svg"))
      : [];
    const slotted = filled.map(({ mark }) => mark.file).sort();
    expect(slotted).toEqual([...files].sort());
  });

  it("draws each file's viewBox and path data unchanged", () => {
    for (const { brand, mark, svg } of filled) {
      expect(attributeValues(svg, "viewBox"), brand).toEqual([mark.viewBox]);
      expect(attributeValues(svg, "d"), brand).toEqual(mark.paths.map((path) => path.d));
    }
  });

  it("keeps files to shapes: no script, link, handler, image or external reference", () => {
    for (const { brand, svg } of filled) {
      const lower = svg.toLowerCase();
      for (const unsafe of ["<script", "href", "<foreignobject", "<image", "<use", "<a "]) {
        expect(lower, brand).not.toContain(unsafe);
      }
      expect(lower, brand).not.toMatch(/\son[a-z]+\s*=/);
      expect(lower, brand).not.toMatch(/url\((?!#)/);
    }
  });

  it("draws a filled slot at 28 px, hidden from assistive technology, and nothing for an empty one", () => {
    for (const brand of BRANDS) {
      const html = renderToStaticMarkup(<MapMark brand={brand} />);
      const mark = MAP_MARKS[brand];
      if (!mark) {
        expect(html, brand).toBe("");
        continue;
      }
      expect(html).toContain(`viewBox="${mark.viewBox}" width="28" height="28"`);
      expect(html).toContain('aria-hidden="true" focusable="false" class="map-mark"');
      expect(attributeValues(html, "d")).toEqual(mark.paths.map((path) => path.d));
      expect(attributeValues(html, "fill")).toEqual(mark.paths.map((path) => path.fill));
    }
  });
});
