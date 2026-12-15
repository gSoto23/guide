import { BENEFIT_CODE_PATTERN } from "@guidesk/domain";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { createdAt, inList } from "./columns.js";
import { business, zone } from "./network.js";
import { purchase, redemption } from "./provider.js";
import { stay } from "./stays.js";
import { workspace } from "./tenancy.js";

/**
 * Spec 028: Guidesk Benefits (data model). Codes are created and revoked only by the database
 * (`benefit_code_ensure`, migration 0050, research R4); validity is computed from the stay
 * (research R3).
 */
export const benefitCode = pgTable(
  "benefit_code",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    stayId: uuid("stay_id")
      .notNull()
      .references(() => stay.id, { onDelete: "cascade" }),
    /**
     * The zone the code was made in, or null when its prefix is the property's country code
     * (spec 028 FR-002); the prefix is in the code and never changes.
     */
    zoneId: uuid("zone_id").references(() => zone.id, { onDelete: "restrict" }),
    code: text("code").notNull(),
    /** Up to 30 days after checkout when written (trigger); clamped on read. */
    extendedUntil: date("extended_until"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
    // Spec 031b (D1, research R1): made by the demo command; copied at insert, fixed after.
    demo: boolean("demo").notNull().default(false),
  },
  (t) => [
    uniqueIndex("benefit_code_code_uq").on(t.code),
    uniqueIndex("benefit_code_stay_live_uq")
      .on(t.stayId)
      .where(sql`${t.revokedAt} IS NULL`),
    index("benefit_code_workspace_idx").on(t.workspaceId),
    // A stay's latest code (benefits/me, reports, the stay page) and the cascade from a stay.
    index("benefit_code_stay_idx").on(t.stayId, t.createdAt.desc()),
    index("benefit_code_zone_idx")
      .on(t.zoneId)
      .where(sql`${t.zoneId} IS NOT NULL`),
    check("benefit_code_format", sql`${t.code} ~ ${sql.raw(`'${BENEFIT_CODE_PATTERN.source}'`)}`),
  ],
);

export const POINTS_SOURCES = ["purchase", "redemption", "correction", "reversal"] as const;

/** One line of a code's points ledger (plan §6). Append-only; the sum never goes below zero. */
export const pointsEntry = pgTable(
  "points_entry",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    benefitCodeId: uuid("benefit_code_id")
      .notNull()
      .references(() => benefitCode.id, { onDelete: "cascade" }),
    points: integer("points").notNull(),
    source: text("source", { enum: POINTS_SOURCES }).notNull(),
    /** Spec 029: a purchase's credit and its corrections, written by the purchase triggers. */
    purchaseId: uuid("purchase_id").references((): AnyPgColumn => purchase.id, {
      onDelete: "restrict",
    }),
    /** Spec 029: a redemption's debit; spec 033b: its reversal's credit. */
    redemptionId: uuid("redemption_id").references((): AnyPgColumn => redemption.id, {
      onDelete: "restrict",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    index("points_entry_code_idx").on(t.benefitCodeId, t.createdAt),
    index("points_entry_workspace_idx").on(t.workspaceId),
    index("points_entry_purchase_idx")
      .on(t.purchaseId)
      .where(sql`${t.purchaseId} IS NOT NULL`),
    index("points_entry_redemption_idx")
      .on(t.redemptionId)
      .where(sql`${t.redemptionId} IS NOT NULL`),
    check("points_entry_source_valid", inList(t.source, POINTS_SOURCES)),
    check(
      "points_entry_points_valid",
      sql`${t.points} <> 0 AND ${t.points} BETWEEN -1000000 AND 1000000`,
    ),
    // The triggers always set the link; 028's fixtures credit points without a purchase.
    check(
      "points_entry_source_link",
      sql`(${t.source} = 'purchase' AND ${t.points} > 0 AND ${t.redemptionId} IS NULL)
        OR (${t.source} = 'correction' AND ${t.purchaseId} IS NOT NULL AND ${t.redemptionId} IS NULL)
        OR (${t.source} = 'redemption' AND ${t.points} < 0 AND ${t.purchaseId} IS NULL)
        OR (${t.source} = 'reversal' AND ${t.points} > 0 AND ${t.redemptionId} IS NOT NULL
          AND ${t.purchaseId} IS NULL)`,
    ),
  ],
);

export const MISSING_REPORT_STATUSES = ["pending", "reviewed"] as const;

/** A guest's «¿Falta una compra?» (Q8), reviewed by staff in A4 (spec 033). */
export const missingPurchaseReport = pgTable(
  "missing_purchase_report",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    benefitCodeId: uuid("benefit_code_id")
      .notNull()
      .references(() => benefitCode.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => business.id, { onDelete: "restrict" }),
    purchaseDate: date("purchase_date").notNull(),
    approxAmountCrc: integer("approx_amount_crc").notNull(),
    note: text("note"),
    status: text("status", { enum: MISSING_REPORT_STATUSES }).notNull().default("pending"),
    createdAt: createdAt(),
    /** Spec 033 FR-026: who closed it, when and staff's note, which the guest never sees. */
    reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
  },
  (t) => [
    index("missing_purchase_report_code_idx").on(t.benefitCodeId, t.createdAt),
    index("missing_purchase_report_reviewed_by_idx")
      .on(t.reviewedBy)
      .where(sql`${t.reviewedBy} IS NOT NULL`),
    index("missing_purchase_report_status_idx").on(t.status, t.createdAt),
    index("missing_purchase_report_workspace_idx").on(t.workspaceId),
    index("missing_purchase_report_business_idx").on(t.businessId),
    check("missing_purchase_report_amount_valid", sql`${t.approxAmountCrc} BETWEEN 1 AND 5000000`),
    check(
      "missing_purchase_report_note_length",
      sql`${t.note} IS NULL OR char_length(${t.note}) BETWEEN 1 AND 500`,
    ),
    check("missing_purchase_report_status_valid", inList(t.status, MISSING_REPORT_STATUSES)),
    check(
      "missing_purchase_report_review_note_length",
      sql`${t.reviewNote} IS NULL OR char_length(${t.reviewNote}) BETWEEN 1 AND 500`,
    ),
    check(
      "missing_purchase_report_review_shape",
      sql`(${t.status} = 'pending') = (${t.reviewedAt} IS NULL)
        AND (${t.status} = 'pending') = (${t.reviewNote} IS NULL)`,
    ),
  ],
);
