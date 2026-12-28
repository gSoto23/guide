import { and, eq, inArray, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm";
import {
  cardSave,
  chatUsageDaily,
  extractionRequest,
  guideAiRequest,
  guideDocument,
  guideLink,
  importItem,
  importRun,
  interviewTurn,
  invoicePhoto,
  mediaObject,
  networkImage,
  planUsageNotice,
  stay,
  tvScreen,
  upload,
  type Database,
} from "@guidesk/db";
import { EXAMPLE_STAY, invoiceMediaPrefix, JOB_QUEUES } from "@guidesk/domain";
import type { MediaStoragePort, ObjectStoragePort } from "@guidesk/integrations";
import { runInJobSpan, type JobSpanDeps } from "./span.js";

/**
 * Spec 040 (audit): the steps that failed in a run, by name, with each step's count (0 for a
 * failed one). The causes stay in `cause`; the message holds only step names.
 */
export class RetentionStepsFailed extends Error {
  readonly steps: (keyof RetentionCounts)[];
  readonly counts: RetentionCounts;

  constructor(
    failures: { step: keyof RetentionCounts; error: unknown }[],
    counts: RetentionCounts,
  ) {
    super(`Retention steps failed: ${failures.map((failure) => failure.step).join(", ")}`, {
      cause: new AggregateError(failures.map((failure) => failure.error)),
    });
    this.name = "RetentionStepsFailed";
    this.steps = failures.map((failure) => failure.step);
    this.counts = counts;
  }
}

/**
 * The daily retention job (feature 002 data model §6, T121). Each rule is one bounded update,
 * so a run that stops halfway is finished by the next one:
 *
 * - extraction input text and recognized text, 7 days after the request;
 * - guest names, 12 months after checkout (pending OQ-35);
 * - uploads past their 24-hour expiry, with their objects;
 * - CSV runs left waiting (validation or confirmation) for more than 7 days are cancelled;
 * - CSV row values, 7 days after the run finishes;
 * - any calendar link left on an item of a finished or cancelled run;
 * - feature 003: interview answers and transcripts, and text read from documents, 7 days after
 *   they were written; published versions beyond the latest 20 per guide, never the current one;
 *   media no item, block, or kept version uses, 24 hours after it became unused; and AI request
 *   rows after 12 months (data model §6).
 * - feature 005: conversations 12 months after the stay's checkout (or the last message without a
 *   stay), and daily chat usage after 13 months.
 * - feature 007: "test the assistant" runs (with their traces) after 30 days, and instruction
 *   versions that are neither current nor referenced by a trace.
 * - feature 008: add-on requests (with the guest's note) 12 months after their stay's checkout.
 * - spec 029 (research R8, security.md): invoice photos no purchase points to (never attached, or
 *   replaced by a correction) 24 hours after they were made, with their upload and media; a
 *   purchase's photo files 24 months after it arrived, unless an open audit warning names it (the
 *   row stays, `purged`); a purchase's location 12 months after it arrived.
 * - spec 030 (research D15): bookings 12 months after their date, with their events; the
 *   purchase and the validation stay.
 * - spec 034b: tries to save a card, 90 days after they started (no card is in them).
 * - spec 039 (design D5): what the public leaves on the stage's public example stay, 24 hours
 *   after it was made: device sessions, chat conversations (with their messages and traces) and
 *   the house's open counts.
 *
 * Each rule is a step of its own: one that fails does not stop the others, and the run then fails
 * naming the failed steps (spec 040).
 *
 * It logs counts only, never values.
 */
export const RETENTION_CRON = "15 4 * * *";

const DAY_MS = 86_400_000;
/** Extraction input and CSV row values are kept 7 days (data model §6). */
const SHORT_RETENTION_DAYS = 7;
/** Guest names are kept 12 months after checkout (Confidential class; OQ-35). */
const GUEST_NAME_MONTHS = 12;
/** Expired uploads handled per run; the bucket's 1-day lifecycle rule is the backstop. */
const UPLOAD_BATCH = 500;
/** Published versions kept per guide (feature 003 FR-055). */
const KEPT_VERSIONS = 20;
/** AI usage rows are kept 12 months (feature 003 data model §6). */
const AI_REQUEST_MONTHS = 12;
/** Unused media handled per run. */
const MEDIA_BATCH = 200;
/** Feature 005: conversations are kept 12 months, daily chat usage 13 months (data model §5). */
const CONVERSATION_MONTHS = 12;
const CHAT_USAGE_MONTHS = 13;
const CONVERSATION_BATCH = 1000;
/** Feature 007 research R12, R13: tests are kept 30 days; old instruction versions while traced. */
const ASSISTANT_TEST_DAYS = 30;
const INSTRUCTION_BATCH = 1000;
/** Feature 008 research R9: requests are kept 12 months after their stay's checkout, like chats. */
const SERVICE_REQUEST_MONTHS = 12;
const SERVICE_REQUEST_BATCH = 1000;
/** Spec 029: invoice photos and purchase locations (security.md retention table). */
const INVOICE_PHOTO_MONTHS = 24;
const PURCHASE_LOCATION_MONTHS = 12;
const PHOTO_BATCH = 200;
const LOCATION_BATCH = 1000;
/** Spec 030 research D15: bookings are kept 12 months after their date. */
const BOOKING_MONTHS = 12;
const BOOKING_BATCH = 1000;
/** Spec 034b data model §2: tries to save a card; the limits look back a day. */
const CARD_SAVE_DAYS = 90;

/**
 * Spec 027 (auditor follow-up): a staff photo still `processing` an hour after it was added never
 * got a job (the send after the commit failed) or used up its attempts. The scan times out after
 * 10 minutes, so an hour leaves room for the job's retries.
 */
const STUCK_NETWORK_IMAGE_MS = 60 * 60_000;

export interface RetentionDeps {
  db: Database;
  storage: ObjectStoragePort;
  /** Feature 003: the media bucket, for unused media (absent in feature 002 tests). */
  media?: MediaStoragePort;
  now?: () => Date;
  span?: JobSpanDeps;
}

export interface RetentionCounts {
  extractionInputs: number;
  guestNames: number;
  uploads: number;
  cancelledRuns: number;
  stuckRuns: number;
  stuckImages: number;
  rowValues: number;
  calendarLinks: number;
  interviewContent: number;
  documentText: number;
  versions: number;
  unusedMedia: number;
  deletedMedia: number;
  aiRequests: number;
  stayLinks: number;
  propertyLinks: number;
  tvLinks: number;
  conversations: number;
  chatUsage: number;
  assistantTests: number;
  instructionVersions: number;
  serviceRequests: number;
  planUsageNotices: number;
  orphanInvoicePhotos: number;
  purgedInvoicePhotos: number;
  purchaseLocations: number;
  bookings: number;
  cardSaves: number;
  exampleSessions: number;
  exampleConversations: number;
  exampleOpens: number;
}

function daysBefore(now: Date, days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

/** The calendar date `months` months before `now`, in UTC. */
function monthsBefore(now: Date, months: number): string {
  const date = new Date(now);
  date.setUTCMonth(date.getUTCMonth() - months);
  return date.toISOString().slice(0, 10);
}

export async function runRetention(deps: RetentionDeps): Promise<RetentionCounts> {
  const { db } = deps;
  const now = deps.now?.() ?? new Date();
  const weekAgo = daysBefore(now, SHORT_RETENTION_DAYS);
  const counts: Partial<RetentionCounts> = {};
  const failures: { step: keyof RetentionCounts; error: unknown }[] = [];
  // Spec 040 (audit): a rule that fails, such as a refused S3 call, is noted and the others still
  // run; the run fails at the end, so the job is retried and the failure is seen.
  const step = async (name: keyof RetentionCounts, run: () => Promise<number>): Promise<void> => {
    try {
      counts[name] = await run();
    } catch (error: unknown) {
      counts[name] = 0;
      failures.push({ step: name, error });
    }
  };

  await step("extractionInputs", async () => {
    const rows = await db
      .update(extractionRequest)
      .set({ inputText: null, recognizedText: null, inputDeletedAt: now })
      .where(
        and(
          isNull(extractionRequest.inputDeletedAt),
          lt(extractionRequest.createdAt, weekAgo),
          or(isNotNull(extractionRequest.inputText), isNotNull(extractionRequest.recognizedText)),
        ),
      )
      .returning({ id: extractionRequest.id });
    return rows.length;
  });

  await step("guestNames", async () => {
    const rows = await db
      .update(stay)
      .set({ guestName: null })
      .where(
        and(isNotNull(stay.guestName), lt(stay.checkoutDate, monthsBefore(now, GUEST_NAME_MONTHS))),
      )
      .returning({ id: stay.id });
    return rows.length;
  });

  // Objects first: a row marked deleted is never looked at again.
  await step("uploads", async () => {
    const expired = await db
      .select({ id: upload.id, objectKey: upload.objectKey })
      .from(upload)
      .where(and(ne(upload.status, "deleted"), lt(upload.expiresAt, now)))
      .limit(UPLOAD_BATCH);
    for (const item of expired) {
      await deps.storage.delete(item.objectKey);
    }
    if (expired.length > 0) {
      await db
        .update(upload)
        .set({ status: "deleted", deletedAt: now })
        .where(
          inArray(
            upload.id,
            expired.map((item) => item.id),
          ),
        );
    }
    return expired.length;
  });

  await step("cancelledRuns", async () => {
    const rows = await db
      .update(importRun)
      .set({ status: "cancelled", finishedAt: now })
      .where(
        and(
          eq(importRun.kind, "csv"),
          inArray(importRun.status, ["validating", "awaiting_confirmation"]),
          lt(importRun.createdAt, weekAgo),
        ),
      )
      .returning({ id: importRun.id });
    return rows.length;
  });

  await step("rowValues", async () => {
    const rows = await db
      .update(importItem)
      .set({ rowValues: null })
      .where(
        and(
          isNotNull(importItem.rowValues),
          sql`${importItem.importRunId} IN (
          SELECT id FROM import_run WHERE finished_at IS NOT NULL AND finished_at < ${weekAgo}
        )`,
        ),
      )
      .returning({ id: importItem.id });
    return rows.length;
  });

  // Audit S3: a csv.import that used up its retries leaves its run `running`, and the pending
  // items keep their link and codes. After a day the run counts as failed, so the next step
  // clears them.
  await step("stuckRuns", async () => {
    const stuckRuns = await db
      .update(importRun)
      .set({ status: "failed", finishedAt: now })
      .where(
        and(
          eq(importRun.kind, "csv"),
          eq(importRun.status, "running"),
          lt(importRun.startedAt, daysBefore(now, 1)),
        ),
      )
      .returning({ id: importRun.id });
    if (stuckRuns.length > 0) {
      await db
        .update(importItem)
        .set({ outcome: "failed", reasonCode: "internal" })
        .where(
          and(
            inArray(
              importItem.importRunId,
              stuckRuns.map((run) => run.id),
            ),
            eq(importItem.outcome, "pending"),
          ),
        );
    }
    return stuckRuns.length;
  });

  // Saved or rejected links and codes are cleared by csv.import, and cancelled runs by the API;
  // this catches anything a failed job left behind (spec 026, R13).
  await step("calendarLinks", async () => {
    const rows = await db
      .update(importItem)
      .set({
        calendarUrlCiphertext: null,
        gateCodeCiphertext: null,
        lockboxCodeCiphertext: null,
        wifiPasswordCiphertext: null,
        dataKeyId: null,
      })
      .where(
        and(
          or(
            isNotNull(importItem.calendarUrlCiphertext),
            isNotNull(importItem.gateCodeCiphertext),
            isNotNull(importItem.lockboxCodeCiphertext),
            isNotNull(importItem.wifiPasswordCiphertext),
          ),
          sql`${importItem.importRunId} IN (
          SELECT id FROM import_run WHERE status IN ('completed', 'failed', 'cancelled')
        )`,
        ),
      )
      .returning({ id: importItem.id });
    return rows.length;
  });

  // Spec 027: staff photos left in «Revisando» are rejected like a scan that never finished, and
  // their upload and any media the file processor wrote are deleted.
  await step("stuckImages", async () => {
    const stuckImages = await db
      .update(networkImage)
      .set({ status: "rejected", rejectReason: "scan_timeout" })
      .where(
        and(
          eq(networkImage.status, "processing"),
          lt(networkImage.createdAt, new Date(now.getTime() - STUCK_NETWORK_IMAGE_MS)),
        ),
      )
      .returning({ uploadKey: networkImage.uploadKey, prefix: networkImage.objectPrefix });
    for (const image of stuckImages) {
      await deps.storage.delete(image.uploadKey);
      await deps.media?.deletePrefix(image.prefix);
    }
    return stuckImages.length;
  });

  // Feature 003 (data model §6).
  await step("interviewContent", async () => {
    const rows = await db
      .update(interviewTurn)
      .set({ answerText: null, transcript: null, contentDeletedAt: now })
      .where(
        and(
          isNull(interviewTurn.contentDeletedAt),
          lt(interviewTurn.createdAt, weekAgo),
          or(isNotNull(interviewTurn.answerText), isNotNull(interviewTurn.transcript)),
        ),
      )
      .returning({ id: interviewTurn.id });
    return rows.length;
  });

  await step("documentText", async () => {
    const rows = await db
      .update(guideDocument)
      .set({ text: null, textDeletedAt: now })
      .where(
        and(
          isNull(guideDocument.textDeletedAt),
          isNotNull(guideDocument.text),
          lt(sql`coalesce(${guideDocument.readAt}, ${guideDocument.createdAt})`, weekAgo),
        ),
      )
      .returning({ id: guideDocument.id });
    return rows.length;
  });

  // Versions beyond the latest 20 of each guide, never the one guests read.
  await step("versions", async () => {
    const versions = await db.execute<{ id: string }>(sql`
    DELETE FROM guide_version v
    USING (
      SELECT id, row_number() OVER (PARTITION BY guide_id ORDER BY number DESC) AS rank
      FROM guide_version
    ) ranked
    WHERE v.id = ranked.id
      AND ranked.rank > ${KEPT_VERSIONS}
      AND NOT EXISTS (SELECT 1 FROM guide g WHERE g.published_version_id = v.id)
    RETURNING v.id
  `);
    return versions.rows.length;
  });

  // Media nothing uses any more starts its 24 hours; media used again stops them.
  const usage = sql`(
    EXISTS (SELECT 1 FROM guide_item i WHERE i.media_id = ${mediaObject.id})
    -- Feature 016: property covers and extras photos are in use too.
    OR EXISTS (SELECT 1 FROM property p WHERE p.cover_media_id = ${mediaObject.id})
    OR EXISTS (SELECT 1 FROM extra x WHERE x.media_id = ${mediaObject.id})
    -- Spec 032b: a block's photo, in the draft and in published versions.
    OR EXISTS (SELECT 1 FROM guide_section s WHERE s.cover_media_id = ${mediaObject.id})
    OR EXISTS (
      SELECT 1 FROM guide_version v
      WHERE v.workspace_id = ${mediaObject.workspaceId}
        AND jsonb_path_exists(v.snapshot, '$.** ? (@.mediaId == $id || @.coverMediaId == $id)', jsonb_build_object('id', ${mediaObject.id}::text))
    )
    OR EXISTS (
      SELECT 1 FROM shared_block b
      WHERE b.workspace_id = ${mediaObject.workspaceId}
        AND b.published_snapshot IS NOT NULL
        AND jsonb_path_exists(b.published_snapshot, '$.** ? (@.mediaId == $id)', jsonb_build_object('id', ${mediaObject.id}::text))
    )
  )`;
  await step("unusedMedia", async () => {
    await db
      .update(mediaObject)
      .set({ unreferencedSince: null })
      .where(and(isNotNull(mediaObject.unreferencedSince), usage));
    const unusedMedia = await db
      .update(mediaObject)
      .set({ unreferencedSince: now })
      .where(
        and(
          isNull(mediaObject.unreferencedSince),
          inArray(mediaObject.status, ["ready", "rejected"]),
          lt(mediaObject.createdAt, daysBefore(now, 1)),
          sql`NOT ${usage}`,
        ),
      )
      .returning({ id: mediaObject.id });
    return unusedMedia.length;
  });
  await step("deletedMedia", async () => {
    const doomed = await db
      .select({ id: mediaObject.id, prefix: mediaObject.objectPrefix })
      .from(mediaObject)
      .where(
        and(
          isNotNull(mediaObject.unreferencedSince),
          lt(mediaObject.unreferencedSince, daysBefore(now, 1)),
        ),
      )
      .limit(MEDIA_BATCH);
    let deletedMedia = 0;
    if (deps.media) {
      for (const item of doomed) {
        // Objects first: a row left behind is retried tomorrow.
        await deps.media.deletePrefix(item.prefix);
        await db.delete(mediaObject).where(eq(mediaObject.id, item.id));
        deletedMedia += 1;
      }
    }
    return deletedMedia;
  });

  await step("aiRequests", async () => {
    const rows = await db
      .delete(guideAiRequest)
      .where(
        lt(guideAiRequest.createdAt, new Date(`${monthsBefore(now, AI_REQUEST_MONTHS)}T00:00:00Z`)),
      )
      .returning({ id: guideAiRequest.id });
    return rows.length;
  });

  // Feature 004 (data model §7): stay links and their device sessions once their Benefits ended
  // (ADR-0017: the end of checkout + 30 in the house's zone; the UTC date must pass checkout + 31,
  // so no zone is cut short), or 30 days after the link was revoked or replaced, and replaced
  // property links after 30 days.
  const monthAgo = daysBefore(now, 30);
  await step("stayLinks", async () => {
    const stayLinks = await db.execute<{ id: string }>(sql`
    DELETE FROM stay_link l
    USING stay s
    WHERE s.id = l.stay_id
      AND (
        (l.status <> 'active' AND l.ended_at < ${monthAgo})
        OR s.checkout_date < ${monthAgo.toISOString().slice(0, 10)}::date - 1
        OR (s.status = 'cancelled' AND s.cancelled_at < ${monthAgo})
      )
    RETURNING l.id
  `);
    return stayLinks.rows.length;
  });
  await step("propertyLinks", async () => {
    const rows = await db
      .delete(guideLink)
      .where(and(eq(guideLink.status, "replaced"), lt(guideLink.replacedAt, monthAgo)))
      .returning({ id: guideLink.id });
    return rows.length;
  });
  // Spec 040 Part I: a TV link «Cambiar enlace» replaced, with its paired screens by cascade, after
  // 30 days. An active link keeps its removed screens, so it keeps needing the window.
  await step("tvLinks", async () => {
    const rows = await db
      .delete(tvScreen)
      .where(and(eq(tvScreen.status, "replaced"), lt(tvScreen.replacedAt, monthAgo)))
      .returning({ id: tvScreen.id });
    return rows.length;
  });

  // Spec 039 (design D5 §3, the auditor's conditions 1 and 5): the public example stay keeps what
  // the public leaves for 24 hours. Its device sessions (their cookies last as long); the
  // conversations on it, with their messages and traces by cascade, so nothing the public typed
  // stays longer than a day; and its house's open counts, which name no device. The house belongs to
  // its own seeded account, with no other stay. Reveals are in the append-only security log, which
  // names the session and the stay but holds nothing the public typed; its retention is its own.
  const exampleCutoff = new Date(now.getTime() - EXAMPLE_STAY.sessionHours * 3_600_000);
  await step("exampleSessions", async () => {
    const sessions = await db.execute<{ id: string }>(sql`
    DELETE FROM guide_session g
     USING stay_link l, stay s
     WHERE l.id = g.stay_link_id AND s.id = l.stay_id AND s.public_example
       AND g.created_at < ${exampleCutoff.toISOString()}::timestamptz
    RETURNING g.id
  `);
    return sessions.rows.length;
  });
  await step("exampleConversations", async () => {
    const conversations = await db.execute<{ id: string }>(sql`
    DELETE FROM conversation c
     USING stay s
     WHERE s.id = c.stay_id AND s.public_example
       AND c.created_at < ${exampleCutoff.toISOString()}::timestamptz
    RETURNING c.id
  `);
    return conversations.rows.length;
  });
  await step("exampleOpens", async () => {
    const opens = await db.execute<{ day: string }>(sql`
    DELETE FROM guide_open_daily o
     USING stay s
     WHERE s.public_example AND o.property_id = s.property_id AND o.workspace_id = s.workspace_id
       AND o.day < ${exampleCutoff.toISOString().slice(0, 10)}::date
    RETURNING o.day
  `);
    return opens.rows.length;
  });

  // Feature 005 (data model §5, FR-033): conversations, with their messages, drafts, and traces by
  // cascade, 12 months after the stay's checkout, or 12 months after the last message when the
  // conversation has no stay; daily chat usage after 13 months.
  const conversationCutoff = monthsBefore(now, CONVERSATION_MONTHS);
  await step("conversations", async () => {
    const conversations = await db.execute<{ id: string }>(sql`
    DELETE FROM conversation
    WHERE id IN (
      SELECT c.id
        FROM conversation c
        LEFT JOIN stay s ON s.id = c.stay_id
       WHERE (s.id IS NOT NULL AND s.checkout_date < ${conversationCutoff}::date)
          OR (s.id IS NULL AND c.last_message_at < ${conversationCutoff}::date)
       LIMIT ${CONVERSATION_BATCH}
    )
    RETURNING id
  `);
    return conversations.rows.length;
  });
  await step("chatUsage", async () => {
    const rows = await db
      .delete(chatUsageDaily)
      .where(lt(chatUsageDaily.day, monthsBefore(now, CHAT_USAGE_MONTHS)))
      .returning({ day: chatUsageDaily.day });
    return rows.length;
  });
  // Feature 011: AI usage notices with the same horizon as the counts they describe.
  await step("planUsageNotices", async () => {
    const rows = await db
      .delete(planUsageNotice)
      .where(lt(planUsageNotice.month, monthsBefore(now, CHAT_USAGE_MONTHS)))
      .returning({ month: planUsageNotice.month });
    return rows.length;
  });

  await step("cardSaves", async () => {
    const rows = await db
      .delete(cardSave)
      .where(lt(cardSave.createdAt, daysBefore(now, CARD_SAVE_DAYS)))
      .returning({ id: cardSave.id });
    return rows.length;
  });

  // Feature 007: tests and their traces (cascade) after 30 days; instruction versions no settings
  // row points to and no trace refers to (FR-021: versions live as long as the traces they explain).
  await step("assistantTests", async () => {
    const assistantTests = await db.execute<{ id: string }>(sql`
    DELETE FROM assistant_test WHERE created_at < ${daysBefore(now, ASSISTANT_TEST_DAYS).toISOString()}::timestamptz
    RETURNING id
  `);
    return assistantTests.rows.length;
  });
  await step("instructionVersions", async () => {
    const instructionVersions = await db.execute<{ id: string }>(sql`
    DELETE FROM assistant_instruction_version
    WHERE id IN (
      SELECT v.id FROM assistant_instruction_version v
       WHERE NOT EXISTS (SELECT 1 FROM assistant_settings s WHERE s.instruction_version_id = v.id)
         AND NOT EXISTS (
           SELECT 1 FROM agent_trace t
            WHERE t.workspace_instruction_version_id = v.id
         )
       LIMIT ${INSTRUCTION_BATCH}
    )
    RETURNING id
  `);
    return instructionVersions.rows.length;
  });

  // Feature 008 (research R9): requests 12 months after their stay's checkout; the daily counts
  // carry no personal data and stay for analytics (spec 010).
  await step("serviceRequests", async () => {
    const serviceRequests = await db.execute<{ id: string }>(sql`
    DELETE FROM service_request
    WHERE id IN (
      SELECT r.id
        FROM service_request r
        JOIN stay s ON s.id = r.stay_id
       WHERE s.checkout_date < ${monthsBefore(now, SERVICE_REQUEST_MONTHS)}::date
       LIMIT ${SERVICE_REQUEST_BATCH}
    )
    RETURNING id
  `);
    return serviceRequests.rows.length;
  });

  // Spec 029. Files first, then the row: a row left behind is retried tomorrow. Without the media
  // bucket (feature 002 tests) the photo rules wait, so no row loses track of its files.
  const photoCutoff = new Date(`${monthsBefore(now, INVOICE_PHOTO_MONTHS)}T00:00:00Z`);
  const unattached = sql`NOT EXISTS (
    SELECT 1 FROM purchase p WHERE p.invoice_photo_id = ${invoicePhoto.id}
  )`;
  await step("orphanInvoicePhotos", async () => {
    const media = deps.media;
    if (!media) return 0;
    let deletedPhotos = 0;
    const orphans = await db
      .select({
        id: invoicePhoto.id,
        businessId: invoicePhoto.businessId,
        uploadKey: invoicePhoto.uploadKey,
      })
      .from(invoicePhoto)
      .where(and(lt(invoicePhoto.createdAt, daysBefore(now, 1)), unattached))
      .limit(PHOTO_BATCH);
    for (const photo of orphans) {
      await deps.storage.delete(photo.uploadKey);
      await media.deletePrefix(invoiceMediaPrefix(photo.businessId, photo.id));
      const deleted = await db
        .delete(invoicePhoto)
        .where(and(eq(invoicePhoto.id, photo.id), unattached))
        .returning({ id: invoicePhoto.id });
      deletedPhotos += deleted.length;
    }
    return deletedPhotos;
  });

  // Every purchase that shows the photo arrived 24 months ago, no open warning names it, and
  // staff are not waiting for a business's answer about it (spec 033 FR-024).
  await step("purgedInvoicePhotos", async () => {
    const media = deps.media;
    if (!media) return 0;
    const expiredPhotos = await db.execute<{ id: string; business_id: string; upload_key: string }>(
      sql`
      SELECT f.id, f.business_id, f.upload_key
        FROM invoice_photo f
       WHERE f.status <> 'purged'
         AND EXISTS (SELECT 1 FROM purchase p WHERE p.invoice_photo_id = f.id)
         AND NOT EXISTS (
           SELECT 1 FROM purchase p
            WHERE p.invoice_photo_id = f.id
              AND (
                p.received_at >= ${photoCutoff.toISOString()}::timestamptz
                OR EXISTS (
                  SELECT 1 FROM audit_warning w WHERE w.purchase_id = p.id AND w.status = 'open'
                )
                OR EXISTS (
                  SELECT 1 FROM purchase_review r
                   WHERE r.purchase_id = p.id AND r.status = 'clarification'
                )
              )
         )
       LIMIT ${PHOTO_BATCH}
    `,
    );
    let purged = 0;
    for (const photo of expiredPhotos.rows) {
      await deps.storage.delete(photo.upload_key);
      await media.deletePrefix(invoiceMediaPrefix(photo.business_id, photo.id));
      await db
        .update(invoicePhoto)
        .set({ status: "purged", objectKey: null, rejectReason: null })
        .where(eq(invoicePhoto.id, photo.id));
      purged += 1;
    }
    return purged;
  });

  // Locations go after 12 months; the purchase's guard lets the system role clear them.
  await step("purchaseLocations", async () => {
    const purchaseLocations = await db.execute<{ id: string }>(sql`
    UPDATE purchase
       SET latitude = NULL, longitude = NULL, accuracy_m = NULL, location_purged_at = ${now.toISOString()}::timestamptz
     WHERE id IN (
       SELECT id FROM purchase
        WHERE location_purged_at IS NULL
          AND received_at < ${new Date(`${monthsBefore(now, PURCHASE_LOCATION_MONTHS)}T00:00:00Z`).toISOString()}::timestamptz
        LIMIT ${LOCATION_BATCH}
     )
    RETURNING id
  `);
    return purchaseLocations.rows.length;
  });

  // Spec 030 (research D15): events go by cascade, a validation that named the booking keeps its
  // row (`booking_id` set to null), and the purchase stays.
  await step("bookings", async () => {
    const bookings = await db.execute<{ id: string }>(sql`
    DELETE FROM booking
    WHERE id IN (
      SELECT id FROM booking
       WHERE local_date < ${monthsBefore(now, BOOKING_MONTHS)}::date
       LIMIT ${BOOKING_BATCH}
    )
    RETURNING id
  `);
    return bookings.rows.length;
  });

  const done = counts as RetentionCounts;
  if (failures.length > 0) throw new RetentionStepsFailed(failures, done);
  return done;
}

/** The pg-boss handler for the daily schedule: one span with the counts (constitution VIII). */
export function createRetentionHandler(deps: RetentionDeps) {
  return async (): Promise<void> => {
    await runInJobSpan(
      { queue: JOB_QUEUES.retentionDaily },
      async (span) => {
        let counts: RetentionCounts;
        try {
          counts = await runRetention(deps);
        } catch (error: unknown) {
          // Spec 040: how many steps failed; the span then fails with the error.
          if (error instanceof RetentionStepsFailed) span.set({ "job.failed": error.steps.length });
          throw error;
        }
        span.set({
          "job.outcome": "completed",
          "retention.extraction_inputs": counts.extractionInputs,
          "retention.guest_names": counts.guestNames,
          "retention.uploads": counts.uploads,
          "retention.cancelled_runs": counts.cancelledRuns,
          "retention.stuck_runs": counts.stuckRuns,
          "retention.stuck_images": counts.stuckImages,
          "retention.row_values": counts.rowValues,
          "retention.calendar_links": counts.calendarLinks,
          "retention.interview_content": counts.interviewContent,
          "retention.document_text": counts.documentText,
          "retention.versions": counts.versions,
          "retention.unused_media": counts.unusedMedia,
          "retention.deleted_media": counts.deletedMedia,
          "retention.ai_requests": counts.aiRequests,
          "retention.stay_links": counts.stayLinks,
          "retention.property_links": counts.propertyLinks,
          "retention.tv_links": counts.tvLinks,
          "retention.conversations": counts.conversations,
          "retention.chat_usage": counts.chatUsage,
          "retention.assistant_tests": counts.assistantTests,
          "retention.instruction_versions": counts.instructionVersions,
          "retention.service_requests": counts.serviceRequests,
          "retention.plan_usage_notices": counts.planUsageNotices,
          "retention.orphan_invoice_photos": counts.orphanInvoicePhotos,
          "retention.purged_invoice_photos": counts.purgedInvoicePhotos,
          "retention.purchase_locations": counts.purchaseLocations,
          "retention.bookings": counts.bookings,
          "retention.card_saves": counts.cardSaves,
          "retention.example_sessions": counts.exampleSessions,
          "retention.example_conversations": counts.exampleConversations,
          "retention.example_opens": counts.exampleOpens,
        });
      },
      deps.span,
    );
  };
}
