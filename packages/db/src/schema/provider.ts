import {
  AUDIT_WARNING_RULES,
  AUDIT_WARNING_STATUSES,
  BENEFIT_CODE_PATTERN,
  INVOICE_PHOTO_STATUSES,
  INVOICE_UPLOAD_MAX_BYTES,
  INVOICE_UPLOAD_TYPES,
  MAX_PURCHASE_TOTAL_CRC,
  MAX_TYPED_CODE_LENGTH,
  VALIDATION_RESULTS,
} from "@guidesk/domain";
import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { benefitCode } from "./benefits.js";
import { booking } from "./bookings.js";
import { createdAt, inList } from "./columns.js";
import { business, businessAccess, businessOffer, souvenir } from "./network.js";
import { workspace } from "./tenancy.js";

/**
 * Spec 029: the provider panel (data model). Business rows are read and written by the business's
 * accesses under `app_current_business_id()` policies; staff read them; points move only through
 * the purchase and redemption triggers (migration 0052). Links to a code and its workspace are
 * `SET NULL` and each row keeps the code's text, because the property and workspace purges delete
 * codes with their stays while a business's records stay.
 */
const CODE_TEXT = sql.raw(`'${BENEFIT_CODE_PATTERN.source}'`);

export const codeValidation = pgTable(
  "code_validation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => business.id, { onDelete: "restrict" }),
    businessAccessId: uuid("business_access_id")
      .notNull()
      .references(() => businessAccess.id, { onDelete: "restrict" }),
    benefitCodeId: uuid("benefit_code_id").references(() => benefitCode.id, {
      onDelete: "set null",
    }),
    workspaceId: uuid("workspace_id").references(() => workspace.id, { onDelete: "set null" }),
    /** The normalized code; null only for an unknown code. */
    code: text("code"),
    /** What was typed, only for an unknown code. */
    typedCode: text("typed_code"),
    result: text("result", { enum: VALIDATION_RESULTS }).notNull(),
    /** The offer that was current, on a valid or booking result: the purchase copies its rates. */
    offerId: uuid("offer_id").references(() => businessOffer.id, { onDelete: "restrict" }),
    /** Spec 030: the booking this validation came from («Vinieron: registrar», research D8). */
    bookingId: uuid("booking_id").references((): AnyPgColumn => booking.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    // Spec 031b (D1, research R1): made by the demo command; copied at insert, fixed after.
    demo: boolean("demo").notNull().default(false),
  },
  (t) => [
    index("code_validation_business_idx").on(t.businessId, t.createdAt.desc()),
    index("code_validation_booking_idx")
      .on(t.bookingId)
      .where(sql`${t.bookingId} IS NOT NULL`),
    index("code_validation_unknown_idx")
      .on(t.businessAccessId, t.createdAt)
      .where(sql`${t.result} = 'unknown'`),
    index("code_validation_code_idx").on(t.benefitCodeId, t.createdAt),
    index("code_validation_workspace_idx")
      .on(t.workspaceId)
      .where(sql`${t.workspaceId} IS NOT NULL`),
    index("code_validation_offer_idx")
      .on(t.offerId)
      .where(sql`${t.offerId} IS NOT NULL`),
    check("code_validation_result_valid", inList(t.result, VALIDATION_RESULTS)),
    check(
      "code_validation_unknown_shape",
      sql`((${t.result} = 'unknown') = (${t.typedCode} IS NOT NULL))
        AND ((${t.result} = 'unknown') = (${t.code} IS NULL))
        AND (${t.result} <> 'unknown' OR ${t.benefitCodeId} IS NULL)`,
    ),
    check("code_validation_code_valid", sql`${t.code} IS NULL OR ${t.code} ~ ${CODE_TEXT}`),
    check(
      "code_validation_typed_length",
      sql`${t.typedCode} IS NULL OR char_length(${t.typedCode}) <= ${sql.raw(String(MAX_TYPED_CODE_LENGTH))}`,
    ),
    check(
      "code_validation_offer_when_valid",
      sql`${t.offerId} IS NULL OR ${t.result} IN ('valid', 'booking')`,
    ),
  ],
);

export const invoicePhoto = pgTable(
  "invoice_photo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => business.id, { onDelete: "restrict" }),
    validationId: uuid("validation_id")
      .notNull()
      .references(() => codeValidation.id, { onDelete: "restrict" }),
    businessAccessId: uuid("business_access_id")
      .notNull()
      .references(() => businessAccess.id, { onDelete: "restrict" }),
    status: text("status", { enum: INVOICE_PHOTO_STATUSES }).notNull().default("uploading"),
    declaredType: text("declared_type", { enum: INVOICE_UPLOAD_TYPES }).notNull(),
    declaredSize: integer("declared_size").notNull(),
    uploadKey: text("upload_key").notNull(),
    objectKey: text("object_key"),
    rejectReason: text("reject_reason"),
    createdAt: createdAt(),
  },
  (t) => [
    index("invoice_photo_validation_idx").on(t.validationId),
    index("invoice_photo_business_idx").on(t.businessId, t.createdAt),
    index("invoice_photo_access_idx").on(t.businessAccessId),
    index("invoice_photo_uploading_idx")
      .on(t.status, t.createdAt)
      .where(sql`${t.status} = 'uploading'`),
    check("invoice_photo_status_valid", inList(t.status, INVOICE_PHOTO_STATUSES)),
    check("invoice_photo_type_valid", inList(t.declaredType, INVOICE_UPLOAD_TYPES)),
    check(
      "invoice_photo_size_range",
      sql`${t.declaredSize} BETWEEN 1 AND ${sql.raw(String(INVOICE_UPLOAD_MAX_BYTES))}`,
    ),
    check(
      "invoice_photo_ready_object",
      sql`(${t.status} = 'ready') = (${t.objectKey} IS NOT NULL)`,
    ),
    check(
      "invoice_photo_reject_reason",
      sql`(${t.status} = 'rejected') = (${t.rejectReason} IS NOT NULL)`,
    ),
  ],
);

const RATE = (column: AnyPgColumn) => sql`${column} BETWEEN 0 AND 10000`;

export const purchase = pgTable(
  "purchase",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => business.id, { onDelete: "restrict" }),
    validationId: uuid("validation_id")
      .notNull()
      .references(() => codeValidation.id, { onDelete: "restrict" }),
    /** The phone's key for this send (research R5): a retry returns the stored purchase. */
    sendId: uuid("send_id").notNull(),
    benefitCodeId: uuid("benefit_code_id").references((): AnyPgColumn => benefitCode.id, {
      onDelete: "set null",
    }),
    workspaceId: uuid("workspace_id").references(() => workspace.id, { onDelete: "set null" }),
    code: text("code").notNull(),
    offerId: uuid("offer_id")
      .notNull()
      .references(() => businessOffer.id, { onDelete: "restrict" }),
    guestDiscountBp: integer("guest_discount_bp").notNull(),
    guideskCommissionBp: integer("guidesk_commission_bp").notNull(),
    hostCommissionBp: integer("host_commission_bp").notNull(),
    totalCrc: integer("total_crc").notNull(),
    /**
     * ADR-0012: rounded half up, each on its own; the same formula as `commissionCrc`. Multiplied in
     * bigint: ₡5 000 000 at 5 000 bp is 2.5 × 10¹⁰, past `integer`; the result always fits.
     */
    guideskCommissionCrc: integer("guidesk_commission_crc")
      .notNull()
      .generatedAlwaysAs(
        (): SQL =>
          sql`((${purchase.totalCrc}::bigint * ${purchase.guideskCommissionBp} + 5000) / 10000)::integer`,
      ),
    hostCommissionCrc: integer("host_commission_crc")
      .notNull()
      .generatedAlwaysAs(
        (): SQL =>
          sql`((${purchase.totalCrc}::bigint * ${purchase.hostCommissionBp} + 5000) / 10000)::integer`,
      ),
    // Spec 039 FR-030: the receipt photo is optional; a given one is checked by purchase_guard.
    invoicePhotoId: uuid("invoice_photo_id").references(() => invoicePhoto.id, {
      onDelete: "restrict",
    }),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    accuracyM: integer("accuracy_m"),
    deviceTime: timestamp("device_time", { withTimezone: true }).notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    registeredBy: uuid("registered_by")
      .notNull()
      .references(() => businessAccess.id, { onDelete: "restrict" }),
    correctedAt: timestamp("corrected_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    locationPurgedAt: timestamp("location_purged_at", { withTimezone: true }),
    // Spec 031b (D1, research R1): made by the demo command; copied at insert, fixed after.
    demo: boolean("demo").notNull().default(false),
  },
  (t) => [
    uniqueIndex("purchase_live_validation_uq")
      .on(t.validationId)
      .where(sql`${t.cancelledAt} IS NULL`),
    index("purchase_validation_idx").on(t.validationId),
    index("purchase_business_device_idx").on(t.businessId, t.deviceTime.desc()),
    // Spec 033 (research R7): A1's month sums and A4's «Todas las compras».
    index("purchase_device_idx")
      .on(t.deviceTime)
      .where(sql`${t.cancelledAt} IS NULL`),
    index("purchase_code_idx")
      .on(t.benefitCodeId)
      .where(sql`${t.benefitCodeId} IS NOT NULL`),
    index("purchase_workspace_idx")
      .on(t.workspaceId)
      .where(sql`${t.workspaceId} IS NOT NULL`),
    index("purchase_offer_idx").on(t.offerId),
    index("purchase_registered_by_idx").on(t.registeredBy),
    index("purchase_invoice_photo_idx").on(t.invoicePhotoId),
    index("purchase_location_retention_idx")
      .on(t.receivedAt)
      .where(sql`${t.locationPurgedAt} IS NULL`),
    check(
      "purchase_total_range",
      sql`${t.totalCrc} BETWEEN 1 AND ${sql.raw(String(MAX_PURCHASE_TOTAL_CRC))}`,
    ),
    check(
      "purchase_rates_range",
      sql`${RATE(t.guestDiscountBp)} AND ${RATE(t.guideskCommissionBp)} AND ${RATE(t.hostCommissionBp)}`,
    ),
    check("purchase_code_valid", sql`${t.code} ~ ${CODE_TEXT}`),
    check(
      "purchase_location_shape",
      sql`(${t.latitude} IS NULL) = (${t.longitude} IS NULL)
        AND (${t.latitude} IS NULL) = (${t.accuracyM} IS NULL)
        AND (${t.latitude} IS NULL) = (${t.locationPurgedAt} IS NOT NULL)`,
    ),
    check(
      "purchase_location_range",
      sql`${t.latitude} IS NULL OR (${t.latitude} BETWEEN -90 AND 90
        AND ${t.longitude} BETWEEN -180 AND 180 AND ${t.accuracyM} BETWEEN 0 AND 100000)`,
    ),
  ],
);

export const redemption = pgTable(
  "redemption",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => business.id, { onDelete: "restrict" }),
    validationId: uuid("validation_id")
      .notNull()
      .references(() => codeValidation.id, { onDelete: "restrict" }),
    benefitCodeId: uuid("benefit_code_id").references((): AnyPgColumn => benefitCode.id, {
      onDelete: "set null",
    }),
    workspaceId: uuid("workspace_id").references(() => workspace.id, { onDelete: "set null" }),
    code: text("code").notNull(),
    businessAccessId: uuid("business_access_id")
      .notNull()
      .references(() => businessAccess.id, { onDelete: "restrict" }),
    points: integer("points").notNull(),
    costCrc: integer("cost_crc").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("redemption_validation_uq").on(t.validationId),
    index("redemption_business_idx").on(t.businessId, t.createdAt.desc()),
    // Spec 033b: «Canjes» in A4 lists a month's redemptions across businesses, newest first.
    index("redemption_created_idx").on(t.createdAt.desc()),
    index("redemption_code_idx")
      .on(t.benefitCodeId)
      .where(sql`${t.benefitCodeId} IS NOT NULL`),
    index("redemption_workspace_idx")
      .on(t.workspaceId)
      .where(sql`${t.workspaceId} IS NOT NULL`),
    index("redemption_access_idx").on(t.businessAccessId),
    check("redemption_code_valid", sql`${t.code} ~ ${CODE_TEXT}`),
    check("redemption_points_range", sql`${t.points} BETWEEN 1 AND 1000000`),
    check("redemption_cost_range", sql`${t.costCrc} BETWEEN 0 AND 50000000`),
  ],
);

export const redemptionItem = pgTable(
  "redemption_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    redemptionId: uuid("redemption_id")
      .notNull()
      .references(() => redemption.id, { onDelete: "cascade" }),
    souvenirId: uuid("souvenir_id")
      .notNull()
      .references(() => souvenir.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    points: integer("points").notNull(),
    costCrc: integer("cost_crc").notNull(),
  },
  (t) => [
    unique("redemption_item_souvenir_uq").on(t.redemptionId, t.souvenirId),
    index("redemption_item_souvenir_idx").on(t.souvenirId),
    check("redemption_item_name_length", sql`char_length(${t.name}) BETWEEN 1 AND 80`),
    check("redemption_item_points_range", sql`${t.points} BETWEEN 1 AND 100000`),
    check("redemption_item_cost_range", sql`${t.costCrc} BETWEEN 1 AND 1000000`),
  ],
);

export const auditWarning = pgTable(
  "audit_warning",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    rule: text("rule", { enum: AUDIT_WARNING_RULES }).notNull(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => business.id, { onDelete: "restrict" }),
    businessAccessId: uuid("business_access_id").references(() => businessAccess.id, {
      onDelete: "restrict",
    }),
    benefitCodeId: uuid("benefit_code_id").references(() => benefitCode.id, {
      onDelete: "set null",
    }),
    purchaseId: uuid("purchase_id").references(() => purchase.id, { onDelete: "restrict" }),
    /** Small facts for the reviewer (e.g. `{ "missingPoints": 12 }`), never guest data. */
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
    status: text("status", { enum: AUDIT_WARNING_STATUSES }).notNull().default("open"),
    reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    note: text("note"),
    /**
     * Spec 033 (research R2): one warning per heavy-use pattern, e.g. `heavy_day:<code>:<day>`;
     * null for the rules that may repeat.
     */
    dedupeKey: text("dedupe_key"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_warning_status_idx").on(t.status, t.createdAt),
    uniqueIndex("audit_warning_dedupe_uq")
      .on(t.dedupeKey)
      .where(sql`${t.dedupeKey} IS NOT NULL`),
    index("audit_warning_business_idx").on(t.businessId, t.rule, t.createdAt),
    index("audit_warning_access_idx")
      .on(t.businessAccessId)
      .where(sql`${t.businessAccessId} IS NOT NULL`),
    index("audit_warning_code_idx")
      .on(t.benefitCodeId)
      .where(sql`${t.benefitCodeId} IS NOT NULL`),
    index("audit_warning_purchase_idx")
      .on(t.purchaseId)
      .where(sql`${t.purchaseId} IS NOT NULL`),
    index("audit_warning_reviewed_by_idx")
      .on(t.reviewedBy)
      .where(sql`${t.reviewedBy} IS NOT NULL`),
    check("audit_warning_rule_valid", inList(t.rule, AUDIT_WARNING_RULES)),
    check("audit_warning_status_valid", inList(t.status, AUDIT_WARNING_STATUSES)),
    check("audit_warning_detail_size", sql`octet_length(${t.detail}::text) <= 2000`),
    check(
      "audit_warning_note_length",
      sql`${t.note} IS NULL OR char_length(${t.note}) BETWEEN 1 AND 500`,
    ),
    check(
      "audit_warning_dedupe_key_length",
      sql`${t.dedupeKey} IS NULL OR char_length(${t.dedupeKey}) BETWEEN 1 AND 200`,
    ),
    // Spec 033 FR-015: a reviewed warning has its time and note; an open one has neither.
    check(
      "audit_warning_review_shape",
      sql`(${t.status} = 'open') = (${t.reviewedAt} IS NULL)
        AND (${t.status} = 'open') = (${t.note} IS NULL)`,
    ),
  ],
);

export const PURCHASE_REVIEW_STATUSES = ["correct", "clarification"] as const;

/**
 * Staff's invoice review (spec 033 FR-017, FR-022, FR-023; research R3). No row: «Por revisar».
 * `clarification` keeps the question asked; the only change allowed after is to `correct`.
 */
export const purchaseReview = pgTable(
  "purchase_review",
  {
    purchaseId: uuid("purchase_id")
      .primaryKey()
      .references(() => purchase.id, { onDelete: "restrict" }),
    status: text("status", { enum: PURCHASE_REVIEW_STATUSES }).notNull(),
    question: text("question"),
    reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("purchase_review_reviewed_by_idx")
      .on(t.reviewedBy)
      .where(sql`${t.reviewedBy} IS NOT NULL`),
    check("purchase_review_status_valid", inList(t.status, PURCHASE_REVIEW_STATUSES)),
    check(
      "purchase_review_question_length",
      sql`${t.question} IS NULL OR char_length(${t.question}) BETWEEN 1 AND 500`,
    ),
    check(
      "purchase_review_question_shape",
      sql`${t.status} <> 'clarification' OR ${t.question} IS NOT NULL`,
    ),
  ],
);

export const PURCHASE_STAFF_CHANGE_KINDS = ["correction", "cancellation"] as const;

/**
 * A staff correction or cancellation of a purchase (spec 033b FR-001 to FR-005; research R1, R2).
 * Staff insert the row; its triggers (migration 0065) check the total staff saw and apply the
 * change as the database owner, so the purchase's own triggers move the points, the host's share
 * and the booking, while the application role keeps the 30-minute window. Never changed after.
 */
export const purchaseStaffChange = pgTable(
  "purchase_staff_change",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => purchase.id, { onDelete: "restrict" }),
    kind: text("kind", { enum: PURCHASE_STAFF_CHANGE_KINDS }).notNull(),
    totalBefore: integer("total_before").notNull(),
    totalAfter: integer("total_after"),
    reason: text("reason").notNull(),
    changedBy: text("changed_by").references(() => user.id, { onDelete: "set null" }),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("purchase_staff_change_purchase_idx").on(t.purchaseId, t.changedAt),
    index("purchase_staff_change_changed_by_idx")
      .on(t.changedBy)
      .where(sql`${t.changedBy} IS NOT NULL`),
    check("purchase_staff_change_kind_valid", inList(t.kind, PURCHASE_STAFF_CHANGE_KINDS)),
    check(
      "purchase_staff_change_totals",
      sql`${t.totalBefore} BETWEEN 1 AND ${sql.raw(String(MAX_PURCHASE_TOTAL_CRC))}
        AND CASE ${t.kind}
          WHEN 'correction' THEN ${t.totalAfter} BETWEEN 1 AND ${sql.raw(String(MAX_PURCHASE_TOTAL_CRC))}
            AND ${t.totalAfter} <> ${t.totalBefore}
          ELSE ${t.totalAfter} IS NULL
        END`,
    ),
    check("purchase_staff_change_reason_length", sql`char_length(${t.reason}) BETWEEN 1 AND 500`),
  ],
);

/**
 * A staff reversal of a whole redemption (spec 033b FR-007 to FR-010; research R3, R4): at most one
 * per redemption. Its trigger gives the points back; the statement never credits it, or gives the
 * credit back on the next statement. Never changed after.
 */
export const redemptionReversal = pgTable(
  "redemption_reversal",
  {
    redemptionId: uuid("redemption_id")
      .primaryKey()
      .references(() => redemption.id, { onDelete: "restrict" }),
    reason: text("reason").notNull(),
    reversedBy: text("reversed_by").references(() => user.id, { onDelete: "set null" }),
    reversedAt: timestamp("reversed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("redemption_reversal_reversed_by_idx")
      .on(t.reversedBy)
      .where(sql`${t.reversedBy} IS NOT NULL`),
    index("redemption_reversal_reversed_at_idx").on(t.reversedAt),
    check("redemption_reversal_reason_length", sql`char_length(${t.reason}) BETWEEN 1 AND 500`),
  ],
);
