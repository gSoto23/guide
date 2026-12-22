import { describe, expect, it } from "vitest";
import { INVOICE_UPLOAD_MAX_BYTES } from "@guidesk/domain";
import {
  INVOICE_HEIGHT,
  INVOICE_WIDTH,
  invoiceJpeg,
  invoiceRaster,
  type InvoiceText,
} from "../../src/seed/invoice-image.js";

/** Spec 031b T016 (research R6): the seed's drawn invoice photo. */
const INVOICE: InvoiceText = {
  business: "Volcán y Río Aventura",
  issued: "2026-11-14 12:35",
  reference: "PRUEBA-000123",
  lines: [
    { label: "Tour de medio día", amountCrc: 32_000 },
    { label: "Transporte", amountCrc: 8_000 },
    { label: "Seguro", amountCrc: 2_500 },
  ],
  totalCrc: 42_500,
};

/** The segments before the scan, by marker. */
function segments(bytes: Buffer): Map<number, Buffer> {
  const found = new Map<number, Buffer>();
  let offset = 2;
  while (offset < bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1]!;
    const length = bytes.readUInt16BE(offset + 2);
    found.set(marker, bytes.subarray(offset + 4, offset + 2 + length));
    if (marker === 0xda) break;
    offset += 2 + length;
  }
  return found;
}

describe("the seed's invoice photo", () => {
  it("is a baseline grayscale JPEG of 600 × 896, within the invoice upload limit", () => {
    const bytes = invoiceJpeg(INVOICE);
    expect([...bytes.subarray(0, 2)]).toEqual([0xff, 0xd8]);
    expect([...bytes.subarray(-2)]).toEqual([0xff, 0xd9]);
    const frame = segments(bytes).get(0xc0)!;
    expect(frame[0]).toBe(8);
    expect(frame.readUInt16BE(1)).toBe(INVOICE_HEIGHT);
    expect(frame.readUInt16BE(3)).toBe(INVOICE_WIDTH);
    expect(frame[5]).toBe(1);
    expect(segments(bytes).has(0xc4)).toBe(true);
    expect(bytes.length).toBeLessThan(INVOICE_UPLOAD_MAX_BYTES);
    // The same invoice draws the same bytes; another draws others.
    expect(invoiceJpeg(INVOICE).equals(bytes)).toBe(true);
    expect(invoiceJpeg({ ...INVOICE, totalCrc: 42_600 }).equals(bytes)).toBe(false);
  });

  it("carries the PRUEBA mark at the top and the total in ink", () => {
    const { width, pixels } = invoiceRaster(INVOICE);
    const darkIn = (x: number, y: number, w: number, h: number) => {
      let dark = 0;
      for (let row = y; row < y + h; row += 1) {
        for (let col = x; col < x + w; col += 1) if (pixels[row * width + col]! < 128) dark += 1;
      }
      return dark;
    };
    // «PRUEBA» at scale 14 spans about 490 × 98 px from y = 56; a clear band sits above it.
    expect(darkIn(55, 56, 490, 98)).toBeGreaterThan(7_000);
    expect(darkIn(40, 32, 520, 20)).toBe(0);
    // The total's row, under the last line.
    expect(darkIn(48, 576, 200, 28)).toBeGreaterThan(200);
  });
});
