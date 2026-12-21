import { readdirSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlatformMark } from "../src/brands/platform-mark.js";
import { PLATFORM_MARKS, platformOf, type PlatformBrand } from "../src/brands/platform-marks.js";

/**
 * Spec 040 item 16: each platform's slot draws its file in `assets/platforms/` byte for byte. The
 * files are the founder's, cleaned for use as an image (ADR-0011 amendment, 2026-12-21); every
 * other channel gets the neutral mark.
 */
const FOLDER = new URL("../assets/platforms/", import.meta.url);
const PREFIX = "data:image/svg+xml;base64,";
const BRANDS = Object.keys(PLATFORM_MARKS) as PlatformBrand[];
const filled = BRANDS.flatMap((brand) => {
  const mark = PLATFORM_MARKS[brand];
  return mark ? [{ brand, mark, bytes: readFileSync(new URL(mark.file, FOLDER)) }] : [];
});

describe("the platforms' marks (spec 040 item 16, ADR-0011 amendment 2026-12-21)", () => {
  it("has a slot for every file in assets/platforms, and a file for every filled slot", () => {
    const files = readdirSync(FOLDER).filter((name) => name.endsWith(".svg"));
    expect(filled.map(({ mark }) => mark.file).sort()).toEqual([...files].sort());
  });

  it("holds each file's bytes unchanged", () => {
    for (const { brand, mark, bytes } of filled) {
      expect(mark.src.startsWith(PREFIX), brand).toBe(true);
      expect(Buffer.from(mark.src.slice(PREFIX.length), "base64").equals(bytes), brand).toBe(true);
    }
  });

  it("keeps files self-contained: no script, handler, reference, id or outside address", () => {
    for (const { brand, bytes } of filled) {
      const lower = bytes.toString("utf8").toLowerCase();
      for (const unsafe of [
        "<script",
        "<foreignobject",
        "<image",
        "<iframe",
        "<a ",
        "<a>",
        "<style",
      ]) {
        expect(lower, brand).not.toContain(unsafe);
      }
      expect(lower, brand).not.toMatch(/\son[a-z]+\s*=/);
      expect(lower, brand).not.toContain("url(");
      expect(lower, brand).not.toContain("href");
      expect(lower, brand).not.toMatch(/\sid="/);
      const outside = lower.replaceAll(/\sxmlns(?::[a-z]+)?="[^"]*"/g, "");
      expect(outside, brand).not.toContain("://");
    }
  });

  it("knows Airbnb and Booking.com by the names feeds give stays, and nothing else", () => {
    expect(platformOf("Airbnb")).toBe("airbnb");
    expect(platformOf("Booking.com")).toBe("booking");
    for (const other of ["Vrbo", "Direct", "Mi web", "airbnb"])
      expect(platformOf(other)).toBeNull();
  });

  it("draws a filled slot as an image with an empty text alternative, and the house otherwise", () => {
    const airbnb = renderToStaticMarkup(<PlatformMark channel="Airbnb" />);
    expect(airbnb).toBe(
      `<img src="${PLATFORM_MARKS.airbnb?.src}" alt="" width="16" height="16" decoding="async" class="platform-mark"/>`,
    );
    const vrbo = renderToStaticMarkup(<PlatformMark channel="Vrbo" size={20} />);
    expect(vrbo).toMatch(
      /^<svg [^>]*width="20"[^>]*aria-hidden="true"[^>]*class="icon platform-mark platform-mark-neutral"/,
    );
  });
});
