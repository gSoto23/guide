import { readdirSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MapMark } from "../src/brands/map-mark.js";
import { MAP_MARKS, type MapBrand } from "../src/brands/map-marks.js";

/**
 * Spec 036b T022 (V2b-3 = B): each map app's slot draws its file in `assets/maps/` byte for byte.
 * The files are the founder's (ADR-0011 amendment, 2026-12-15); an empty slot draws nothing.
 */
const FOLDER = new URL("../assets/maps/", import.meta.url);
const PREFIX = "data:image/svg+xml;base64,";
const BRANDS = Object.keys(MAP_MARKS) as MapBrand[];
const filled = BRANDS.flatMap((brand) => {
  const mark = MAP_MARKS[brand];
  return mark ? [{ brand, mark, bytes: readFileSync(new URL(mark.file, FOLDER)) }] : [];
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
  it("has a slot for every file in assets/maps, and a file for every filled slot", () => {
    const files = readdirSync(FOLDER).filter((name) => name.endsWith(".svg"));
    expect(filled.map(({ mark }) => mark.file).sort()).toEqual([...files].sort());
  });

  it("holds each file's bytes unchanged", () => {
    for (const { brand, mark, bytes } of filled) {
      expect(mark.src.startsWith(PREFIX), brand).toBe(true);
      expect(Buffer.from(mark.src.slice(PREFIX.length), "base64").equals(bytes), brand).toBe(true);
    }
  });

  it("keeps files self-contained: no script, handler, embedded content or outside reference", () => {
    for (const { brand, bytes } of filled) {
      const lower = bytes.toString("utf8").toLowerCase();
      for (const unsafe of ["<script", "<foreignobject", "<image", "<iframe", "<a ", "<a>"]) {
        expect(lower, brand).not.toContain(unsafe);
      }
      expect(lower, brand).not.toMatch(/\son[a-z]+\s*=/);
      expect(lower, brand).not.toMatch(/url\((?!#)/);
      for (const name of ["href", "xlink:href"]) {
        for (const value of attributeValues(lower, name)) expect(value, brand).toMatch(/^#/);
      }
      // The namespaces aside, no address at all.
      const outside = lower.replaceAll(/\sxmlns(?::[a-z]+)?="[^"]*"/g, "");
      expect(outside, brand).not.toContain("://");
    }
  });

  it("draws a filled slot as a 44 px image with an empty text alternative, and nothing when empty", () => {
    for (const brand of BRANDS) {
      const html = renderToStaticMarkup(<MapMark brand={brand} />);
      const mark = MAP_MARKS[brand];
      if (!mark) {
        expect(html, brand).toBe("");
        continue;
      }
      expect(html).toBe(
        `<img src="${mark.src}" alt="" width="44" height="44" decoding="async" class="${
          mark.ownTile ? "map-mark" : "map-mark map-mark-glyph"
        }"/>`,
      );
    }
  });
});
