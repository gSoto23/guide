import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import sharp, { type OutputInfo } from "sharp";
import { qrData } from "../../src/benefits/qr.js";
import { TV_IMAGE_SIZE, tvImage } from "../../src/guest/tv-image.js";
import { WHITE_LOGO_PNG, WHITE_LOGO_SIZE } from "../../src/guest/tv-logo.js";

/** Spec 040 FR-I07: the TV's picture, Full HD, with the brand's white logo and, in a stay, the QR. */
const OFFICIAL_LOGO = new URL(
  "../../../../docs/brand/logo/guidesk-logo-mono-white.svg",
  import.meta.url,
);

async function pixels(png: Buffer) {
  return sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

/** The picture's pixel at (x, y), as [r, g, b]. */
function at(image: { data: Buffer; info: OutputInfo }, x: number, y: number) {
  const index = (y * image.info.width + x) * image.info.channels;
  return [image.data[index], image.data[index + 1], image.data[index + 2]];
}

// Drawing 1920 × 1080 pictures takes a few seconds under a full parallel `pnpm test`.
describe("the TV's picture", { timeout: 30_000 }, () => {
  it("draws the repository's white logo: the official SVG at 72 pixels high", async () => {
    // Drawn here the way the stored PNG was made; run this first, before the sandbox's block.
    const svg = readFileSync(OFFICIAL_LOGO);
    const { height } = WHITE_LOGO_SIZE;
    const drawn = await sharp(svg, { density: (72 * height) / 48.35 })
      .resize(WHITE_LOGO_SIZE.width, height, { fit: "fill" })
      .png()
      .toBuffer();
    const [fresh, stored] = await Promise.all([pixels(drawn), pixels(WHITE_LOGO_PNG)]);
    expect([stored.info.width, stored.info.height]).toEqual([WHITE_LOGO_SIZE.width, height]);
    let difference = 0;
    for (let index = 0; index < fresh.data.length; index++) {
      difference += Math.abs(fresh.data[index]! - stored.data[index]!);
    }
    expect(difference / fresh.data.length).toBeLessThan(2);
  });

  it("is a 1920 × 1080 PNG with or without a photo and a QR, while the sandbox blocks SVG", async () => {
    // The API loads the sandbox's image decoders in-process: JPEG, PNG and WebP only.
    await import("@guidesk/sandbox/in-process");
    await expect(
      sharp(
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'),
      ).toBuffer(),
    ).rejects.toThrow();
    const photo = await sharp({
      create: { width: 640, height: 480, channels: 3, background: "#336699" },
    })
      .jpeg()
      .toBuffer();
    const qr = qrData("https://guia.test/t/ticket");
    for (const [input, code] of [
      [null, null],
      [null, qr],
      [photo, null],
      [photo, qr],
      [Buffer.from("not a photo"), null],
    ] as const) {
      const png = await tvImage(input, code);
      const meta = await sharp(png).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual([
        "png",
        TV_IMAGE_SIZE.width,
        TV_IMAGE_SIZE.height,
      ]);
    }
  });

  it("puts the QR in dark green on a white card at the right, only during a stay", async () => {
    const qr = qrData("https://guia.test/t/ticket");
    const withQr = await pixels(await tvImage(null, qr));
    const without = await pixels(await tvImage(null, null));
    // The card's centre column: white card padding, then the QR's quiet zone, then modules.
    const cardLeft = TV_IMAGE_SIZE.width - 96 - 560;
    const cardTop = (TV_IMAGE_SIZE.height - 560) / 2;
    expect(at(withQr, cardLeft + 20, cardTop + 280)).toEqual([255, 255, 255]);
    const colours = new Set<string>();
    for (let x = cardLeft + 40; x < cardLeft + 520; x += 3) {
      colours.add(at(withQr, x, cardTop + 280).join(","));
    }
    expect(colours).toContain("10,61,49");
    expect(at(without, cardLeft + 20, cardTop + 280)).not.toEqual([255, 255, 255]);
    // The card's corner stays the background's.
    expect(at(withQr, cardLeft, cardTop)).toEqual(at(without, cardLeft, cardTop));
  });
});
