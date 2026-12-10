import { describe, expect, it } from "vitest";
import { prepareInvoicePhoto, type PhotoDeps } from "../lib/provider/photo";
import { parseColones } from "../lib/provider/purchase";

/**
 * Spec 029 T034 (research R9, FR-023): the invoice photo is downscaled before upload, long edge at
 * most 1 600 px and at most 500 KB, with the quality stepping down first.
 */
function fakeCamera(width: number, height: number, bytesPerPixel: number) {
  const calls: { width: number; height: number; quality: number }[] = [];
  const deps: PhotoDeps = {
    decode: async () => ({ width, height, close: () => undefined }),
    encode: async (_picture, w, h, quality) => {
      calls.push({ width: w, height: h, quality });
      // Only the size is read: no real buffer, so the noisy case does not allocate ~80 MB a call.
      return { size: Math.round(w * h * bytesPerPixel * quality) } as Blob;
    },
  };
  return { deps, calls };
}

describe("prepareInvoicePhoto", () => {
  it("scales a 12 MP photo to 1 600 px and lowers the quality until it fits 500 KB", async () => {
    const { deps, calls } = fakeCamera(4000, 3000, 0.5);
    const result = await prepareInvoicePhoto(new Blob(["x"]), deps);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Math.max(result.width, result.height)).toBe(1600);
    expect(result.height).toBe(1200);
    expect(result.blob.size).toBeLessThanOrEqual(500 * 1024);
    expect(calls[0]!.quality).toBe(0.82);
    expect(calls.map((call) => call.quality)).toEqual([0.82, 0.72, 0.62, 0.52]);
  });

  it("keeps a small photo's size and shrinks the edge only when the quality is not enough", async () => {
    const small = fakeCamera(800, 600, 0.1);
    const kept = await prepareInvoicePhoto(new Blob(["x"]), small.deps);
    expect(kept).toMatchObject({ ok: true, width: 800, height: 600 });
    expect(small.calls).toHaveLength(1);

    const dense = fakeCamera(1600, 1200, 1.2);
    const shrunk = await prepareInvoicePhoto(new Blob(["x"]), dense.deps);
    expect(shrunk.ok).toBe(true);
    if (!shrunk.ok) return;
    expect(shrunk.width).toBeLessThan(1600);
    expect(shrunk.blob.size).toBeLessThanOrEqual(500 * 1024);
  });

  it("refuses what it cannot decode or bring under the limit", async () => {
    const unreadable: PhotoDeps = {
      decode: async () => null,
      encode: async () => new Blob([]),
    };
    expect(await prepareInvoicePhoto(new Blob(["x"]), unreadable)).toEqual({
      ok: false,
      reason: "cannot_decode",
    });
    const noise = fakeCamera(1600, 1200, 50);
    expect(await prepareInvoicePhoto(new Blob(["x"]), noise.deps)).toEqual({
      ok: false,
      reason: "too_large",
    });
  });
});

describe("parseColones", () => {
  it("reads whole colones with or without thousands separators", () => {
    for (const input of ["18000", "18 000", "18.000", "18,000", "₡18 000", " ₡18 000 "]) {
      expect(parseColones(input), input).toBe(18_000);
    }
    expect(parseColones("5.000.000")).toBe(5_000_000);
  });

  it("refuses decimals, zero, more than ₡5 000 000 and text", () => {
    for (const input of ["", "0", "18.5", "18000,50", "5000001", "1.8000", "abc", "-500"]) {
      expect(parseColones(input), input).toBeNull();
    }
  });
});
