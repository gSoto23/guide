import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEMO_BLOCK_PHOTOS, DEMO_PROPERTIES } from "../../src/demo/content.js";
import { DEMO_BUSINESSES } from "../../src/demo/network-content.js";

/**
 * Spec 031b T003 (US5): the demo's 45 photos stay small, each is credited, and each one the content
 * names is there, with none left unused.
 */
const DIR = new URL("../../src/demo/assets/", import.meta.url);
const files = readdirSync(DIR)
  .filter((name) => name.endsWith(".webp"))
  .sort();
const sizes = files.map((name) => statSync(new URL(name, DIR)).size);

describe("the demo's photo assets", () => {
  it("has 45 WebP files, each at most 150 KB and 6.6 MB in all", () => {
    expect(files).toHaveLength(45);
    for (const size of sizes) expect(size).toBeLessThanOrEqual(150 * 1024);
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThanOrEqual(6.6 * 1024 * 1024);
    for (const name of files) {
      const bytes = readFileSync(new URL(name, DIR));
      expect(bytes.subarray(0, 4).toString("latin1")).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString("latin1")).toBe("WEBP");
    }
  });

  it("credits every file in CREDITS.md, and names no file that is not there", () => {
    const credits = readFileSync(new URL("CREDITS.md", DIR), "utf8");
    const named = [...credits.matchAll(/`([a-z0-9-]+\.webp)`/g)].map((match) => match[1]!);
    expect([...new Set(named)].sort()).toEqual(files);
  });

  it("uses every file in the content, and every file the content names exists", () => {
    const used = [
      ...DEMO_PROPERTIES.flatMap((house) => [
        house.cover,
        ...Object.values(house.images ?? {}).flat(),
        // Extras and steps can have no photo (spec 037).
        ...house.extras.flatMap((entry) => entry.photo ?? []),
        ...Object.values(house.sections)
          .flat()
          .flatMap((item) => item.step?.photo ?? []),
      ]),
      ...Object.values(DEMO_BLOCK_PHOTOS),
      ...DEMO_BUSINESSES.flatMap((business) => [
        ...business.photos,
        ...business.souvenirs.map((item) => item.photo),
      ]),
    ];
    expect([...new Set(used)].sort()).toEqual(files);
  });
});
