import sharp, { type OverlayOptions } from "sharp";
import type { QrData } from "@guidesk/contracts";
import { WHITE_LOGO_PNG } from "./tv-logo.js";

/** The TV's picture (spec 040 FR-I07): Full HD, as TVs and digital frames show it. */
export const TV_IMAGE_SIZE = { width: 1920, height: 1080 } as const;

/** Selva green, the brand's primary, when the house has no photo. */
const NO_PHOTO = "#0b7a62";
/** The QR's dark green, as on the TV page (drawing 6-televisor). */
const QR_COLOR = [0x0a, 0x3d, 0x31] as const;
const MARGIN = 96;
const LOGO_TOP = 80;
const CARD = 560;
const CARD_PADDING = 40;
const CARD_RADIUS = 36;
/** The scrim's opacity from the left edge to the right, so the logo reads on any photo. */
const SCRIM = { left: 0.55, right: 0.2 } as const;
/** One QR row run, as qrData writes it: `M{x} {y}h{width}V{y+1}H{x}z`. */
const RUN = /M(\d+) (\d+)h(\d+)V\d+H\d+z/g;

/** One row of the scrim, repeated down the picture. */
function scrimRow(): Buffer {
  const { width } = TV_IMAGE_SIZE;
  const row = Buffer.alloc(width * 4);
  for (let x = 0; x < width; x++) {
    const share = x / (width - 1);
    row[x * 4 + 3] = Math.round(255 * (SCRIM.left + (SCRIM.right - SCRIM.left) * share));
  }
  return row;
}

/** How much of a pixel the card's rounded corners cover, 0 to 1. */
function cornerCover(x: number, y: number): number {
  const cx = Math.min(Math.max(x + 0.5, CARD_RADIUS), CARD - CARD_RADIUS);
  const cy = Math.min(Math.max(y + 0.5, CARD_RADIUS), CARD - CARD_RADIUS);
  const distance = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
  return Math.min(1, Math.max(0, CARD_RADIUS + 0.5 - distance));
}

/**
 * The white card with the QR, as raw RGBA. The QR's runs come from qrData, whose path holds only
 * `M h V H z`, digits and spaces, so nothing from the house's data is drawn here.
 */
function qrCard(qr: QrData): Buffer {
  const card = Buffer.alloc(CARD * CARD * 4);
  for (let y = 0; y < CARD; y++) {
    for (let x = 0; x < CARD; x++) {
      const at = (y * CARD + x) * 4;
      card.fill(255, at, at + 3);
      card[at + 3] = Math.round(255 * cornerCover(x, y));
    }
  }
  const inner = CARD - CARD_PADDING * 2;
  const module = Math.floor(inner / qr.size);
  const offset = CARD_PADDING + Math.floor((inner - module * qr.size) / 2);
  for (const [, x, y, width] of qr.path.matchAll(RUN)) {
    const left = offset + Number(x) * module;
    const top = offset + Number(y) * module;
    const right = left + Number(width) * module;
    for (let py = top; py < top + module; py++) {
      for (let px = left; px < right; px++) {
        const at = (py * CARD + px) * 4;
        card[at] = QR_COLOR[0];
        card[at + 1] = QR_COLOR[1];
        card[at + 2] = QR_COLOR[2];
      }
    }
  }
  return card;
}

/** The photo cropped to fill the picture, or null when it can't be read. */
async function background(photo: Buffer): Promise<Buffer | null> {
  const { width, height } = TV_IMAGE_SIZE;
  return sharp(photo, { limitInputPixels: 50_000_000 })
    .resize(width, height, { fit: "cover" })
    .removeAlpha()
    .raw()
    .toBuffer()
    .catch(() => null);
}

/**
 * The picture as PNG: the photo cropped to fill 1920 × 1080 (selva green without one), a scrim,
 * the white logo top left and, during a stay, the QR on a white card at the right. Drawn from
 * pixels, since this process reads no SVG (the sandbox's image decoders, loaded in-process).
 */
export async function tvImage(photo: Buffer | null, qr: QrData | null): Promise<Buffer> {
  const { width, height } = TV_IMAGE_SIZE;
  const pixels = photo ? await background(photo) : null;
  const base = pixels
    ? sharp(pixels, { raw: { width, height, channels: 3 } })
    : sharp({ create: { width, height, channels: 3, background: NO_PHOTO } });
  const layers: OverlayOptions[] = [
    { input: scrimRow(), raw: { width, height: 1, channels: 4 }, tile: true },
    { input: WHITE_LOGO_PNG, top: LOGO_TOP, left: MARGIN },
  ];
  if (qr) {
    layers.push({
      input: qrCard(qr),
      raw: { width: CARD, height: CARD, channels: 4 },
      top: (height - CARD) / 2,
      left: width - MARGIN - CARD,
    });
  }
  return base.composite(layers).png().toBuffer();
}
