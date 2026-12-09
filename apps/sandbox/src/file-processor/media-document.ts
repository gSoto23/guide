import type { PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { FileProcessResponse } from "../protocol.js";
import type { MediaSink } from "./media-image.js";
import { isPdf, openPdf } from "./pdf.js";

/**
 * Checks one block document (spec 026 R14): a PDF by its magic bytes, at most 10 MB, that opens,
 * is not encrypted and carries no active content, so a guest can read it. It is stored as it
 * came, with no text read and nothing run; guests open it inline through the guest media route.
 */
const MEDIA_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/** Names of actions and parts a guest's viewer could run or open (audit S7). */
const ACTIVE_NAMES = /\/(?:JavaScript|Launch|EmbeddedFiles?|RichMedia)(?![A-Za-z0-9])/;
/** pdfjs's annotation type for an attached file. */
const FILE_ATTACHMENT_ANNOTATION = 17;

function present(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (value instanceof Map) return value.size > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
}

/**
 * True when the PDF has scripts, a launch or other action run on open, attached files, or
 * rich media (audit S7). pdfjs reads the parsed document, which catches names written with
 * escapes or kept in compressed object streams; the byte scan catches what pdfjs exposes only
 * as a link, such as a launch action. An open action that only goes to a page is fine.
 */
async function hasActiveContent(
  document: PDFDocumentProxy,
  bytes: Buffer,
  signal?: AbortSignal,
): Promise<boolean> {
  if (ACTIVE_NAMES.test(bytes.toString("latin1"))) return true;
  if (present(await document.getJSActions())) return true;
  if (present(await document.getAttachments())) return true;
  const open = (await document.getOpenAction()) as { action?: unknown } | null;
  if (open && present(open.action)) return true;
  for (let number = 1; number <= document.numPages; number += 1) {
    signal?.throwIfAborted();
    const page = await document.getPage(number);
    const annotations = (await page.getAnnotations()) as {
      annotationType?: number;
      actions?: unknown;
    }[];
    const active =
      present(await page.getJSActions()) ||
      annotations.some(
        (annotation) =>
          annotation.annotationType === FILE_ATTACHMENT_ANNOTATION || present(annotation.actions),
      );
    page.cleanup();
    if (active) return true;
  }
  return false;
}

export async function processMediaDocument(
  input: Buffer,
  mediaPrefix: string,
  sink: MediaSink,
  signal?: AbortSignal,
): Promise<FileProcessResponse> {
  if (input.length > MEDIA_DOCUMENT_MAX_BYTES) return { error: "too_large" };
  if (!isPdf(input)) return { error: "unsupported_type" };
  const opened = await openPdf(input);
  if ("error" in opened) return { error: opened.error };
  try {
    if (await hasActiveContent(opened.document, input, signal)) return { error: "active_content" };
  } catch {
    // Broken parts, or the time limit (NIT: the path had no timeout of its own).
    return { error: "unreadable" };
  } finally {
    await opened.close();
  }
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
