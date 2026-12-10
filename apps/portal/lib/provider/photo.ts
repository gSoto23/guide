import { INVOICE_PHOTO_MAX_EDGE_PX, INVOICE_PHOTO_TARGET_BYTES } from "@guidesk/domain";

/**
 * The invoice photo before it leaves the phone (spec 029 research R9, FR-023): decoded with its
 * orientation, long edge at most 1 600 px, re-encoded as JPEG with the quality stepping down until
 * it weighs at most 500 KB. Re-encoding also drops the camera's metadata (GPS included) before
 * upload; the worker cleans it again. The original file is never sent.
 */
export type InvoicePhotoResult =
  | { ok: true; blob: Blob; width: number; height: number }
  | { ok: false; reason: "cannot_decode" | "too_large" };

interface Picture {
  width: number;
  height: number;
  close(): void;
}

/** The browser parts, replaceable in tests. */
export interface PhotoDeps {
  decode(file: Blob): Promise<Picture | null>;
  encode(picture: Picture, width: number, height: number, quality: number): Promise<Blob>;
}

const QUALITIES = [0.82, 0.72, 0.62, 0.52, 0.42] as const;
/** Each round after the lowest quality shrinks the long edge by this much. */
const SHRINK = 0.8;
const ROUNDS = 4;

const browser: PhotoDeps = {
  async decode(file) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      return null;
    }
  },
  async encode(picture, width, height, quality) {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2d context");
    context.drawImage(picture as ImageBitmap, 0, 0, width, height);
    return canvas.convertToBlob({ type: "image/jpeg", quality });
  },
};

export async function prepareInvoicePhoto(
  file: Blob,
  deps: PhotoDeps = browser,
): Promise<InvoicePhotoResult> {
  const picture = await deps.decode(file);
  if (!picture) return { ok: false, reason: "cannot_decode" };
  try {
    let edge = Math.min(INVOICE_PHOTO_MAX_EDGE_PX, Math.max(picture.width, picture.height));
    for (let round = 0; round < ROUNDS; round += 1) {
      const scale = edge / Math.max(picture.width, picture.height);
      const width = Math.max(1, Math.round(picture.width * scale));
      const height = Math.max(1, Math.round(picture.height * scale));
      for (const quality of QUALITIES) {
        const blob = await deps.encode(picture, width, height, quality);
        if (blob.size <= INVOICE_PHOTO_TARGET_BYTES) return { ok: true, blob, width, height };
      }
      edge = Math.round(edge * SHRINK);
    }
    return { ok: false, reason: "too_large" };
  } catch {
    return { ok: false, reason: "cannot_decode" };
  } finally {
    picture.close();
  }
}
