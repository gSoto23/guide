import { z } from "zod";

/**
 * Wire protocol of the sandbox functions (research R2, SEC-09, SEC-10): the requests the API and
 * the worker send to `feed-reader` and `file-processor`, and the responses they return. The same
 * schemas validate both sides, so `apps/sandbox` imports this module on its own through the
 * `@guidesk/integrations/sandbox-protocol` entry, which carries no provider SDK. Keep it Zod only.
 *
 * Feed links, recognized text, and CSV rows are restricted or confidential. Nothing here logs,
 * and every object is strict: an unexpected field (a feed summary, say) fails validation instead
 * of crossing the boundary.
 */

/** At most this many entries per feed read (R8). */
export const FEED_MAX_ENTRIES = 5000;
/** At most this many characters of recognized text per screenshot (R3). */
export const FILE_MAX_TEXT_LENGTH = 200_000;
/** At most this many CSV rows, the header included: 500 data rows (R10). */
export const FILE_MAX_ROWS = 501;

/** Longest calendar link the sandbox accepts. */
const MAX_URL_LENGTH = 2048;
/** Longest `ETag` or `Last-Modified` value kept for conditional requests (data model §3). */
const MAX_HEADER_LENGTH = 1024;

const headerValueSchema = z.string().min(1).max(MAX_HEADER_LENGTH);

/** A calendar date, `YYYY-MM-DD`, with no time or zone. */
const calendarDateSchema = z.iso.date();

// --- feed-reader ---

/** Reads one iCal link. `etag` and `lastModified` make the request conditional (R8). */
export const feedReadRequestSchema = z.strictObject({
  url: z.url({ protocol: /^https$/ }).max(MAX_URL_LENGTH),
  etag: headerValueSchema.optional(),
  lastModified: headerValueSchema.optional(),
});
export type FeedReadRequest = z.infer<typeof feedReadRequestSchema>;

/**
 * One feed entry: the iCal `UID`, the dates, and the class from the domain table (FR-022).
 * Summaries, descriptions, reservation links, and phone digits never leave the function.
 */
export const feedEntrySchema = z.strictObject({
  uid: z.string().min(1).max(255),
  start: calendarDateSchema,
  end: calendarDateSchema,
  kind: z.enum(["reservation", "block", "unlabeled"]),
  /**
   * Feature 018: the Airbnb reservation code from the entry's reservation link or description, or
   * null. Optional so a reader deployed before the API still answers.
   */
  reference: z
    .string()
    .regex(/^HM[A-Z0-9]{8}$/)
    .nullable()
    .optional(),
});
export type FeedEntry = z.infer<typeof feedEntrySchema>;

const HTTP_ERROR_CODE = /^http_[1-5]\d\d$/;

/** An unexpected HTTP status from the feed's host, for example `http_404`. */
export type FeedHttpErrorCode = `http_${number}`;

const feedHttpErrorCodeSchema = z
  .templateLiteral(["http_", z.int()])
  .refine((code) => HTTP_ERROR_CODE.test(code));

export const FEED_ERROR_CODES = [
  "not_https",
  "blocked_address",
  "dns_failed",
  "too_many_redirects",
  "too_large",
  "timeout",
  "connection_failed",
  "not_ical",
  "internal",
] as const;

/** Why a feed read failed; stored as `calendar_feed.last_error_code` (data model §3). */
export const feedErrorCodeSchema = z.union([z.enum(FEED_ERROR_CODES), feedHttpErrorCodeSchema]);
export type FeedErrorCode = z.infer<typeof feedErrorCodeSchema>;

/** A `304 Not Modified` answer: the caller keeps the stays it has (R8). */
export const feedNotModifiedSchema = z.strictObject({
  notModified: z.literal(true),
  etag: headerValueSchema.nullable(),
  lastModified: headerValueSchema.nullable(),
});

export const feedEntriesSchema = z.strictObject({
  entries: z.array(feedEntrySchema).max(FEED_MAX_ENTRIES),
  etag: headerValueSchema.nullable(),
  lastModified: headerValueSchema.nullable(),
});

export const feedErrorSchema = z.strictObject({ error: feedErrorCodeSchema });

export const feedReadResponseSchema = z.union([
  feedEntriesSchema,
  feedNotModifiedSchema,
  feedErrorSchema,
]);
export type FeedReadResponse = z.infer<typeof feedReadResponseSchema>;

// --- file-processor ---

/** The key of an uploaded object: `uploads/{workspace_id}/{upload_id}` (data model §2). */
export const UPLOAD_OBJECT_KEY = /^uploads\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;

/** Where the file processor writes a cleaned guide media file (feature 003 data model §5). */
export const MEDIA_OBJECT_PREFIX = /^media\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/$/;

/**
 * Processes one uploaded object: text recognition for a screenshot or a photo, parsing for a CSV
 * file, and, for feature 003 (research R9), reading a PDF, cleaning guide media into the media
 * bucket, or checking a voice note.
 */
export const fileProcessRequestSchema = z
  .strictObject({
    objectKey: z.string().regex(UPLOAD_OBJECT_KEY),
    purpose: z.enum([
      "screenshot",
      "csv",
      "document",
      "media_image",
      "media_video",
      "media_document",
      "audio",
    ]),
    /** Media only: where the cleaned file goes. */
    mediaPrefix: z.string().regex(MEDIA_OBJECT_PREFIX).optional(),
    /** Documents only: read scanned pages with text recognition (flag `GUIDE_SCANNED_PDF`). */
    scannedPdf: z.boolean().optional(),
  })
  .refine(
    (request) => request.purpose.startsWith("media_") === (request.mediaPrefix !== undefined),
    { message: "mediaPrefix is required for media and only for media" },
  );
export type FileProcessRequest = z.infer<typeof fileProcessRequestSchema>;

export const FILE_ERROR_CODES = [
  "unsupported_type",
  "too_large",
  "unreadable",
  "too_many_rows",
  "not_found",
  "internal",
  // Feature 003 (research R9).
  "password_protected",
  "too_many_pages",
  "too_long",
  "unsupported_codec",
  // Spec 026 (audit S7): a block PDF with scripts, launch actions or attached files.
  "active_content",
] as const;

/** Why a file was not processed; stored as `upload.reject_reason` (data model §2). */
export const fileErrorCodeSchema = z.enum(FILE_ERROR_CODES);
export type FileErrorCode = z.infer<typeof fileErrorCodeSchema>;

/** Recognized text of a screenshot (R3). */
export const fileTextSchema = z.strictObject({
  text: z.string().max(FILE_MAX_TEXT_LENGTH),
});

/**
 * Cells of a CSV file; the first row is the header (R10). `#` rows and blank rows are left out,
 * and `rowNumbers` gives each row's number in the file, so errors name the row the host sees in
 * a spreadsheet.
 */
export const fileRowsSchema = z
  .strictObject({
    rows: z.array(z.array(z.string())).max(FILE_MAX_ROWS),
    rowNumbers: z.array(z.int().min(1)).max(FILE_MAX_ROWS),
  })
  .refine((file) => file.rows.length === file.rowNumbers.length);

export const fileErrorSchema = z.strictObject({ error: fileErrorCodeSchema });

/** Text read from a PDF, with page counts (feature 003 research R9). */
export const fileDocumentSchema = z.strictObject({
  text: z.string().max(FILE_MAX_TEXT_LENGTH),
  pages: z.int().min(0),
  scannedPages: z.int().min(0),
});

const mediaVariantSchema = z.strictObject({
  key: z.string().min(1).max(300),
  bytes: z.int().min(0),
  contentType: z.string().min(1).max(60).optional(),
  width: z.int().min(1).optional(),
  height: z.int().min(1).optional(),
});

/**
 * A cleaned guide image or video, or a checked block PDF (spec 026), written to the media bucket
 * (feature 003 research R9).
 */
export const fileMediaSchema = z.strictObject({
  media: z.strictObject({
    kind: z.enum(["image", "video", "document"]),
    variants: z.record(z.string(), mediaVariantSchema),
    bytes: z.int().min(0),
    width: z.int().min(1).optional(),
    height: z.int().min(1).optional(),
    durationMs: z.int().min(0).optional(),
    codec: z.enum(["h264", "hevc"]).optional(),
  }),
});

/** A voice note's container, checked by its magic bytes (feature 003 research R8). */
export const fileAudioSchema = z.strictObject({
  audio: z.strictObject({ container: z.enum(["webm", "ogg", "mp4", "wav"]) }),
});

export const fileProcessResponseSchema = z.union([
  fileTextSchema,
  fileRowsSchema,
  fileDocumentSchema,
  fileMediaSchema,
  fileAudioSchema,
  fileErrorSchema,
]);
export type FileProcessResponse = z.infer<typeof fileProcessResponseSchema>;
