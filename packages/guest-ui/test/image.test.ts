import { describe, expect, it } from "vitest";
import { imageSources, smallWidthOf } from "../src/components/image.js";

/** Spec 036b FR-013 (T045): each variant at its real width, never the nominal 640 and 1600. */
const photo = { url: "/m/large", smallUrl: "/m/small" };

describe("image sources (FR-013)", () => {
  it("fits the small variant in the processor's 640 px box, from the large one's size", () => {
    expect(smallWidthOf(1600, 1067)).toBe(640);
    expect(smallWidthOf(1200, 1600)).toBe(480);
    expect(smallWidthOf(500, 300)).toBe(500);
  });

  it("lists both variants at their widths, with the drawn size", () => {
    expect(imageSources({ ...photo, width: 1600, height: 900 }, "50vw")).toEqual({
      src: "/m/small",
      srcSet: "/m/small 640w, /m/large 1600w",
      sizes: "50vw",
    });
    // A portrait photo: both variants are narrower than their box.
    expect(imageSources({ ...photo, width: 900, height: 1600 }, "50vw").srcSet).toBe(
      "/m/small 360w, /m/large 900w",
    );
  });

  it("gives the large file alone when the variants match, or the size is unknown", () => {
    expect(imageSources({ ...photo, width: 600, height: 400 }, "50vw")).toEqual({
      src: "/m/large",
    });
    expect(imageSources({ ...photo, width: null, height: null }, "50vw")).toEqual({
      src: "/m/large",
    });
    expect(imageSources({ ...photo, smallUrl: null, width: 1600, height: 900 }, "50vw")).toEqual({
      src: "/m/large",
    });
  });
});
