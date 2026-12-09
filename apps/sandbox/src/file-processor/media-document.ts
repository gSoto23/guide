import type { FileProcessResponse } from "../protocol.js";
import type { MediaSink } from "./media-image.js";
import { isPdf, openPdf } from "./pdf.js";

/**
 * Checks one block document (spec 026 R14): a PDF by its magic bytes, at most 10 MB, that opens
 * and is not encrypted, so a guest can read it. It is stored as it came, with no text read and
 * nothing run; guests open it inline through the guest media route.
 */
const MEDIA_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export async function processMediaDocument(
  input: Buffer,
  mediaPrefix: string,
  sink: MediaSink,
): Promise<FileProcessResponse> {
  if (input.length > MEDIA_DOCUMENT_MAX_BYTES) return { error: "too_large" };
  if (!isPdf(input)) return { error: "unsupported_type" };
  const opened = await openPdf(input);
  if ("error" in opened) return { error: opened.error };
  await opened.close();
  const key = `${mediaPrefix}original.pdf`;
  const contentType = "application/pdf";
  await sink.put(key, input, contentType);
  return {
    media: {
      kind: "document",
      variants: { original: { key, bytes: input.length, contentType } },
      bytes: input.length,
    },
  };
}
