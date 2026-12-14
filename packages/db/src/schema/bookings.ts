import {
  BOOKING_ACTORS,
  BOOKING_NOTE_MAX,
  BOOKING_PARTY_MAX,
  BOOKING_PARTY_MIN,
  BOOKING_REASONS,
  BOOKING_STATUSES,
} from "@guidesk/domain";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { benefitCode } from "./benefits.js";
import { createdAt, inList } from "./columns.js";
import { business, businessAccess } from "./network.js";
import { purchase } from "./provider.js";

/**
 * Spec 030: WhatsApp bookings (data model). A booking holds no guest name, number, stay, house or
 * link: the stay is reached only through `code_id`, by the guest API's system handle and staff.
 * Accesses of the business read it and answer it under `app_current_business_id()`; every status
 * move is checked by `booking_guard` and logged by `booking_log` (migration 0055).
 */
export const booking = pgTable(
  "booking",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => business.id, { onDelete: "restrict" }),
    codeId: uuid("code_id")
      .notNull()
      .references(() => benefitCode.id, { onDelete: "cascade" }),
    /** The business-local day; an after-midnight opening keeps the day it starts. */
    localDate: date("local_date").notNull(),
    /** Null when the business doesn't ask the time. */
    localTime: time("local_time"),
    /** Null when the business doesn't ask the number of people. */
    partySize: smallint("party_size"),
    /** Restricted: never logged. */
    note: text("note"),
    language: text("language", { enum: ["es", "en"] }).notNull(),
    status: text("status", { enum: BOOKING_STATUSES }).notNull().default("pending"),
    /**
     * Who made the creation or last status move: stamped by `booking_guard`, which decides it once
     * with invoker rights, and copied into the event by `booking_log` (never taken from a request).
     */
    movedBy: text("moved_by", { enum: BOOKING_ACTORS }).notNull().default("system"),
    reason: text("reason"),
    proposedDate: date("proposed_date"),
    proposedTime: time("proposed_time"),
    answerBy: timestamp("answer_by", { withTimezone: true }).notNull(),
    overAt: timestamp("over_at", { withTimezone: true }).notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    answeredByAccessId: uuid("answered_by_access_id").references(() => businessAccess.id, {
      onDelete: "restrict",
    }),
    /** Purchases are never deleted; a `came` booking must keep its purchase. */
    purchaseId: uuid("purchase_id").references(() => purchase.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
    // Spec 031b (D1, research R1): made by the demo command; copied at insert, fixed after.
    demo: boolean("demo").notNull().default(false),
  },
  (t) => [
    index("booking_business_status_idx").on(t.businessId, t.status, t.answerBy),
    index("booking_open_idx")
      .on(t.answerBy)
      .where(sql`${t.status} IN ('pending', 'proposed')`),
    index("booking_code_idx").on(t.codeId, t.createdAt),
    index("booking_date_idx").on(t.localDate),
    index("booking_answered_by_idx")
      .on(t.answeredByAccessId)
      .where(sql`${t.answeredByAccessId} IS NOT NULL`),
    uniqueIndex("booking_purchase_uq")
      .on(t.purchaseId)
      .where(sql`${t.purchaseId} IS NOT NULL`),
    check("booking_status_valid", inList(t.status, BOOKING_STATUSES)),
    check("booking_moved_by_valid", inList(t.movedBy, BOOKING_ACTORS)),
    check("booking_language_valid", inList(t.language, ["es", "en"])),
    check(
      "booking_party_range",
      sql`${t.partySize} IS NULL OR ${t.partySize} BETWEEN ${sql.raw(String(BOOKING_PARTY_MIN))} AND ${sql.raw(String(BOOKING_PARTY_MAX))}`,
    ),
    check(
      "booking_note_length",
      sql`${t.note} IS NULL OR char_length(${t.note}) BETWEEN 1 AND ${sql.raw(String(BOOKING_NOTE_MAX))}`,
    ),
    check(
      "booking_reason_matches",
      sql`CASE ${t.status}
        WHEN 'declined' THEN ${t.reason} IS NOT NULL AND ${inList(t.reason, BOOKING_REASONS.declined)}
        WHEN 'cancelled' THEN ${t.reason} IS NOT NULL AND ${inList(t.reason, BOOKING_REASONS.cancelled)}
        ELSE ${t.reason} IS NULL END`,
    ),
    check(
      "booking_proposal_matches",
      sql`(${t.status} = 'proposed') = (${t.proposedDate} IS NOT NULL)
        AND (${t.proposedDate} IS NOT NULL OR ${t.proposedTime} IS NULL)`,
    ),
    check(
      "booking_answer_pair",
      sql`(${t.answeredAt} IS NULL) = (${t.answeredByAccessId} IS NULL)`,
    ),
    check("booking_came_has_purchase", sql`(${t.status} = 'came') = (${t.purchaseId} IS NOT NULL)`),
    check("booking_over_after_answer", sql`${t.overAt} >= ${t.answerBy}`),
  ],
);

/** One row per creation and status move, written only by the `booking_log` trigger. */
export const bookingEvent = pgTable(
  "booking_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => booking.id, { onDelete: "cascade" }),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    actor: text("actor", { enum: BOOKING_ACTORS }).notNull(),
    accessId: uuid("access_id").references(() => businessAccess.id, { onDelete: "restrict" }),
    reason: text("reason"),
    proposedDate: date("proposed_date"),
    proposedTime: time("proposed_time"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("booking_event_booking_idx").on(t.bookingId, t.at),
    index("booking_event_access_idx")
      .on(t.accessId)
      .where(sql`${t.accessId} IS NOT NULL`),
    check("booking_event_actor_valid", inList(t.actor, BOOKING_ACTORS)),
    check(
      "booking_event_access_matches",
      sql`(${t.actor} = 'access') = (${t.accessId} IS NOT NULL)`,
    ),
  ],
);
