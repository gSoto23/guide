/**
 * «Escanear código» (spec 039, the founder's mockups of 2026-12-21): the phone's own camera takes a
 * picture through a file input, as for the receipt (no camera permission, no in-page stream), and
 * the browser's barcode reader finds the guest's QR in it. Browsers without one (iPhone Safari)
 * keep the phone camera's own QR reader, which opens the guest's `/v/{code}` link.
 */
interface BarcodeReader {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue: string }>>;
}

interface BarcodeReaderClass {
  new (options: { formats: string[] }): BarcodeReader;
  getSupportedFormats(): Promise<string[]>;
}

function readerClass(): BarcodeReaderClass | null {
  if (typeof window === "undefined") return null;
  const found = (window as unknown as { BarcodeDetector?: BarcodeReaderClass }).BarcodeDetector;
  return typeof found === "function" ? found : null;
}

/** True when this browser can read a QR code from a picture. */
export async function canReadQr(): Promise<boolean> {
  const reader = readerClass();
  if (!reader) return false;
  const formats = await reader.getSupportedFormats().catch((): string[] => []);
  return formats.includes("qr_code");
}

/** The text of the first QR code in the picture, or null. */
export async function readQr(picture: Blob): Promise<string | null> {
  const reader = readerClass();
  if (!reader) return null;
  const bitmap = await createImageBitmap(picture).catch(() => null);
  if (!bitmap) return null;
  try {
    const found = await new reader({ formats: ["qr_code"] }).detect(bitmap).catch(() => []);
    return found[0]?.rawValue ?? null;
  } finally {
    bitmap.close();
  }
}

const LINK_PATH = /^\/(?:v|[a-z]{2}\/provider\/validate)\/([A-Za-z0-9-]{1,40})\/?$/;
const BARE_CODE = /^[A-Za-z0-9-]{4,40}$/;

/**
 * The code in what a QR says: the guest's `/v/{code}` link (or the result page's own address),
 * or a bare code. Null for anything else, so a stray QR never validates.
 */
export function codeFromQr(text: string): string | null {
  const value = text.trim();
  if (BARE_CODE.test(value)) return value.toUpperCase();
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const match = LINK_PATH.exec(url.pathname);
    return match ? match[1]!.toUpperCase() : null;
  } catch {
    return null;
  }
}
