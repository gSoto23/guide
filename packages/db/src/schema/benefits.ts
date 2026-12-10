import { BENEFIT_CODE_PATTERN } from "@guidesk/domain";
import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, inList } from "./columns.js";
import { business, zone } from "./network.js";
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

export const POINTS_SOURCES = ["purchase", "redemption"] as const;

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
    /** The purchase or redemption (spec 029 adds the foreign keys). */
    sourceId: uuid("source_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("points_entry_code_idx").on(t.benefitCodeId, t.createdAt),
    index("points_entry_workspace_idx").on(t.workspaceId),
    check("points_entry_source_valid", inList(t.source, POINTS_SOURCES)),
    check(
      "points_entry_points_valid",
      sql`${t.points} <> 0 AND ${t.points} BETWEEN -1000000 AND 1000000
        AND ((${t.source} = 'purchase') = (${t.points} > 0))`,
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
  },
  (t) => [
    index("missing_purchase_report_code_idx").on(t.benefitCodeId, t.createdAt),
    index("missing_purchase_report_status_idx").on(t.status, t.createdAt),
    index("missing_purchase_report_workspace_idx").on(t.workspaceId),
    index("missing_purchase_report_business_idx").on(t.businessId),
    check("missing_purchase_report_amount_valid", sql`${t.approxAmountCrc} BETWEEN 1 AND 5000000`),
    check(
      "missing_purchase_report_note_length",
      sql`${t.note} IS NULL OR char_length(${t.note}) BETWEEN 1 AND 500`,
    ),
    check("missing_purchase_report_status_valid", inList(t.status, MISSING_REPORT_STATUSES)),
  ],
);
