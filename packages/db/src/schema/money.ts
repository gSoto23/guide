import { sql } from "drizzle-orm";
import {
  bigint,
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
} from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { bytea, createdAt, inList } from "./columns.js";
import { workspaceDataKey } from "./keys.js";
import { business } from "./network.js";
import { property } from "./properties.js";
import { purchase, redemption } from "./provider.js";
import { workspace } from "./tenancy.js";

/**
 * Spec 031: statements, host earnings and payouts (data model, ADR-0012). Amounts are whole
 * colones. Statement lines and earnings are append-only for the application role (migration 0058);
 * earnings come only from the `purchase_host_earning` trigger.
 */
export const STATEMENT_STATUSES = ["sent", "overdue", "paid"] as const;
export const STATEMENT_PAID_METHODS = ["transfer", "sinpe_movil", "none"] as const;
export const STATEMENT_LINE_KINDS = ["purchase", "adjustment", "credit", "reversal"] as const;
export const STATEMENT_LINE_NOTES = ["late", "correction"] as const;
export const HOST_EARNING_SOURCES = ["purchase", "correction"] as const;
export const PAYOUT_BATCH_STATUSES = ["pending", "closed"] as const;
export const PAYOUT_STATUSES = ["pending", "paid", "released"] as const;
export const PAYOUT_METHODS = ["iban", "sinpe_movil"] as const;
export const STATEMENT_CALL_NOTE_MAX = 300;

const MONTH = sql.raw(`'^[0-9]{4}-(0[1-9]|1[0-2])$'`);

export const businessStatement = pgTable(
  "business_statement",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => business.id, { onDelete: "restrict" }),
    month: text("month").notNull(),
    purchasesCount: integer("purchases_count").notNull(),
    salesCrc: bigint("sales_crc", { mode: "number" }).notNull(),
    commissionCrc: bigint("commission_crc", { mode: "number" }).notNull(),
    creditsCrc: bigint("credits_crc", { mode: "number" }).notNull(),
    totalCrc: bigint("total_crc", { mode: "number" }).notNull(),
    invoiceReference: text("invoice_reference").notNull(),
    status: text("status", { enum: STATEMENT_STATUSES }).notNull(),
    dueOn: date("due_on").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    paidOn: date("paid_on"),
    paidMethod: text("paid_method", { enum: STATEMENT_PAID_METHODS }),
    paidBy: text("paid_by").references(() => user.id, { onDelete: "set null" }),
    reminder1At: timestamp("reminder_1_at", { withTimezone: true }),
    reminder2At: timestamp("reminder_2_at", { withTimezone: true }),
    calledAt: timestamp("called_at", { withTimezone: true }),
    calledBy: text("called_by").references(() => user.id, { onDelete: "set null" }),
    callNote: text("call_note"),
    // Spec 031b (D1, research R1): made by the demo command; copied at insert, fixed after.
    demo: boolean("demo").notNull().default(false),
  },
  (t) => [
    uniqueIndex("business_statement_month_uq").on(t.businessId, t.month),
    index("business_statement_month_status_idx").on(t.month, t.status),
    // D-02: every foreign key has an index; nullable ones only where set.
    index("business_statement_paid_by_idx")
      .on(t.paidBy)
      .where(sql`${t.paidBy} IS NOT NULL`),
    index("business_statement_called_by_idx")
      .on(t.calledBy)
      .where(sql`${t.calledBy} IS NOT NULL`),
    check("business_statement_month_shape", sql`${t.month} ~ ${MONTH}`),
    check("business_statement_status_valid", inList(t.status, STATEMENT_STATUSES)),
    check(
      "business_statement_method_valid",
      sql`${t.paidMethod} IS NULL OR ${inList(t.paidMethod, STATEMENT_PAID_METHODS)}`,
    ),
    check(
      "business_statement_total",
      sql`${t.totalCrc} = ${t.commissionCrc} - ${t.creditsCrc} AND ${t.creditsCrc} >= 0
        AND ${t.purchasesCount} >= 0 AND ${t.salesCrc} >= 0`,
    ),
    check(
      "business_statement_paid_shape",
      sql`(${t.status} = 'paid') = (${t.paidOn} IS NOT NULL)
        AND (${t.paidOn} IS NULL) = (${t.paidMethod} IS NULL)
        AND (${t.paidMethod} = 'none') = (${t.totalCrc} = 0)`,
    ),
    check(
      "business_statement_overdue_positive",
      sql`${t.status} <> 'overdue' OR ${t.totalCrc} > 0`,
    ),
    // A zero statement is paid when issued: `paid_shape` alone passes while `paid_method` is NULL.
    check("business_statement_zero_is_paid", sql`${t.totalCrc} <> 0 OR ${t.status} = 'paid'`),
    check(
      "business_statement_call_shape",
      sql`(${t.calledAt} IS NULL) = (${t.callNote} IS NULL)
        AND (${t.callNote} IS NULL OR char_length(${t.callNote}) BETWEEN 1 AND ${sql.raw(String(STATEMENT_CALL_NOTE_MAX))})`,
    ),
  ],
);

export const businessStatementLine = pgTable(
  "business_statement_line",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    statementId: uuid("statement_id")
      .notNull()
      .references(() => businessStatement.id, { onDelete: "restrict" }),
    kind: text("kind", { enum: STATEMENT_LINE_KINDS }).notNull(),
    purchaseId: uuid("purchase_id").references(() => purchase.id, { onDelete: "restrict" }),
    redemptionId: uuid("redemption_id").references(() => redemption.id, {
      onDelete: "restrict",
    }),
    amountCrc: integer("amount_crc").notNull(),
    note: text("note", { enum: STATEMENT_LINE_NOTES }),
    madeMonth: text("made_month"),
  },
  (t) => [
    // A redemption is credited once and, if staff reverse it after, given back once (spec 033b).
    uniqueIndex("business_statement_line_redemption_uq").on(t.redemptionId, t.kind),
    uniqueIndex("business_statement_line_purchase_uq").on(t.statementId, t.purchaseId),
    // A purchase is billed once; later changes come as adjustments.
    uniqueIndex("business_statement_line_purchase_once_uq")
      .on(t.purchaseId)
      .where(sql`${t.kind} = 'purchase'`),
    index("business_statement_line_purchase_idx").on(t.purchaseId),
    check("business_statement_line_kind_valid", inList(t.kind, STATEMENT_LINE_KINDS)),
    check(
      "business_statement_line_shape",
      sql`CASE ${t.kind}
        WHEN 'purchase' THEN ${t.purchaseId} IS NOT NULL AND ${t.redemptionId} IS NULL
          AND ${t.note} IS NULL AND ${t.madeMonth} IS NULL AND ${t.amountCrc} >= 0
        WHEN 'adjustment' THEN ${t.purchaseId} IS NOT NULL AND ${t.redemptionId} IS NULL
          AND ${t.note} IN ('late', 'correction') AND ${t.madeMonth} ~ ${MONTH}
        WHEN 'reversal' THEN ${t.redemptionId} IS NOT NULL AND ${t.purchaseId} IS NULL
          AND ${t.note} IS NULL AND ${t.madeMonth} ~ ${MONTH} AND ${t.amountCrc} >= 0
        ELSE ${t.redemptionId} IS NOT NULL AND ${t.purchaseId} IS NULL
          AND ${t.note} IS NULL AND ${t.madeMonth} IS NULL AND ${t.amountCrc} >= 0
      END`,
    ),
  ],
);

export const hostEarning = pgTable(
  "host_earning",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Null once the workspace is purged: the entry stays so totals add up (spec 031 E2). */
    workspaceId: uuid("workspace_id").references(() => workspace.id, { onDelete: "set null" }),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => purchase.id, { onDelete: "restrict" }),
    propertyId: uuid("property_id").references(() => property.id, { onDelete: "set null" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => business.id, { onDelete: "restrict" }),
    amountCrc: integer("amount_crc").notNull(),
    source: text("source", { enum: HOST_EARNING_SOURCES }).notNull(),
    /** The purchase's device time: the 45 business days count from its Costa Rica date. */
    earnedAt: timestamp("earned_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    // Spec 031b (D1, research R1): made by the demo command; copied at insert, fixed after.
    demo: boolean("demo").notNull().default(false),
  },
  (t) => [
    uniqueIndex("host_earning_purchase_uq")
      .on(t.purchaseId)
      .where(sql`${t.source} = 'purchase'`),
    index("host_earning_workspace_idx").on(t.workspaceId, t.earnedAt.desc()),
    index("host_earning_purchase_idx").on(t.purchaseId),
    index("host_earning_property_idx")
      .on(t.propertyId)
      .where(sql`${t.propertyId} IS NOT NULL`),
    index("host_earning_business_idx").on(t.businessId),
    check("host_earning_source_valid", inList(t.source, HOST_EARNING_SOURCES)),
    check(
      "host_earning_amount",
      sql`(${t.source} = 'purchase' AND ${t.amountCrc} > 0) OR (${t.source} = 'correction' AND ${t.amountCrc} <> 0)`,
    ),
  ],
);

export const payoutBatch = pgTable(
  "payout_batch",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The month's last Costa Rica business day. */
    payoutOn: date("payout_on").notNull(),
    status: text("status", { enum: PAYOUT_BATCH_STATUSES }).notNull().default("pending"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    exportCount: integer("export_count").notNull().default(0),
    lastExportedAt: timestamp("last_exported_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    // Spec 031b (D1, research R1): made by the demo command; copied at insert, fixed after.
    demo: boolean("demo").notNull().default(false),
  },
  (t) => [
    uniqueIndex("payout_batch_pending_uq")
      .on(t.status)
      .where(sql`${t.status} = 'pending'`),
    index("payout_batch_created_by_idx")
      .on(t.createdBy)
      .where(sql`${t.createdBy} IS NOT NULL`),
    check("payout_batch_status_valid", inList(t.status, PAYOUT_BATCH_STATUSES)),
    check("payout_batch_closed_shape", sql`(${t.status} = 'closed') = (${t.closedAt} IS NOT NULL)`),
  ],
);

export const payout = pgTable(
  "payout",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => payoutBatch.id, { onDelete: "restrict" }),
    workspaceId: uuid("workspace_id").references(() => workspace.id, { onDelete: "set null" }),
    amountCrc: integer("amount_crc").notNull(),
    status: text("status", { enum: PAYOUT_STATUSES }).notNull().default("pending"),
    /** The payout details' masked hint when the batch was frozen. */
    detailsHint: text("details_hint").notNull(),
    /**
     * The payout details' `changed_at` when the batch was frozen: the bank list pays only details
     * that still match it (review S2). Null on payouts frozen before migration 0060.
     */
    detailsChangedAt: timestamp("details_changed_at", { withTimezone: true }),
    paidOn: date("paid_on"),
    paidBy: text("paid_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    // Spec 031b (D1, research R1): made by the demo command; copied at insert, fixed after.
    demo: boolean("demo").notNull().default(false),
  },
  (t) => [
    index("payout_batch_idx").on(t.batchId),
    index("payout_workspace_idx").on(t.workspaceId),
    index("payout_paid_by_idx")
      .on(t.paidBy)
      .where(sql`${t.paidBy} IS NOT NULL`),
    check("payout_status_valid", inList(t.status, PAYOUT_STATUSES)),
    check("payout_amount_positive", sql`${t.amountCrc} > 0`),
    check("payout_paid_shape", sql`(${t.status} = 'paid') = (${t.paidOn} IS NOT NULL)`),
  ],
);

export const payoutLine = pgTable(
  "payout_line",
  {
    payoutId: uuid("payout_id")
      .notNull()
      .references(() => payout.id, { onDelete: "cascade" }),
    hostEarningId: uuid("host_earning_id")
      .notNull()
      .references(() => hostEarning.id, { onDelete: "restrict" }),
    amountCrc: integer("amount_crc").notNull(),
  },
  (t) => [
    uniqueIndex("payout_line_earning_uq").on(t.hostEarningId),
    index("payout_line_payout_idx").on(t.payoutId),
  ],
);

export const payoutDetails = pgTable(
  "payout_details",
  {
    workspaceId: uuid("workspace_id")
      .primaryKey()
      .references(() => workspace.id, { onDelete: "cascade" }),
    method: text("method", { enum: PAYOUT_METHODS }).notNull(),
    /** Restricted (SEC-26): the vault envelope of the number, the holder's name and ID. */
    detailsCiphertext: bytea("details_ciphertext").notNull(),
    dataKeyId: uuid("data_key_id")
      .notNull()
      .references(() => workspaceDataKey.id),
    hint: text("hint").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
    changedBy: text("changed_by").references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [
    index("payout_details_data_key_idx").on(t.dataKeyId),
    index("payout_details_changed_by_idx")
      .on(t.changedBy)
      .where(sql`${t.changedBy} IS NOT NULL`),
    check("payout_details_method_valid", inList(t.method, PAYOUT_METHODS)),
    check("payout_details_hint_length", sql`char_length(${t.hint}) BETWEEN 1 AND 60`),
  ],
);
