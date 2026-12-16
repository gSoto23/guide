import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  ATTEMPT_CAUSES,
  ATTEMPT_RESULTS,
  CARD_REMOVAL_REASONS,
  CHARGE_STATES,
  PLANS,
} from "@guidesk/domain";
import { user } from "./auth.js";
import { bytea, createdAt, inList, updatedAt } from "./columns.js";
import { workspaceDataKey } from "./keys.js";
import { workspace } from "./tenancy.js";

/**
 * Spec 034b: the card on file, the days each house spends on each plan, and the plans' monthly
 * charges (data model). Amounts are integer USD cents, months are `YYYY-MM` and days are Costa Rica
 * days. The application role only reads here, and never the token (migration 0067): the API writes
 * with the system connection after its guards.
 */
export const PAYMENT_PROVIDERS = ["simulated", "tilopay"] as const;

export const planCard = pgTable(
  "plan_card",
  {
    /** Made by the application: the vault binds the token to it. */
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    provider: text("provider", { enum: PAYMENT_PROVIDERS }).notNull(),
    /**
     * Restricted (FR-006): the vault envelope of the gateway's token and the email it was saved
     * with. Null once the gateway deleted the token.
     */
    tokenCiphertext: bytea("token_ciphertext"),
    dataKeyId: uuid("data_key_id").references(() => workspaceDataKey.id),
    brand: text("brand").notNull(),
    last4: char("last4", { length: 4 }).notNull(),
    expiresMonth: char("expires_month", { length: 7 }),
    addedBy: text("added_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    /** Null for the card on file. */
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedReason: text("removed_reason", { enum: CARD_REMOVAL_REASONS }),
  },
  (t) => [
    uniqueIndex("plan_card_on_file_uq")
      .on(t.workspaceId)
      .where(sql`${t.removedAt} IS NULL`),
    // Removed cards whose token the gateway still holds: the hourly job deletes them.
    index("plan_card_to_delete_idx")
      .on(t.workspaceId)
      .where(sql`${t.removedAt} IS NOT NULL AND ${t.tokenCiphertext} IS NOT NULL`),
    index("plan_card_data_key_idx").on(t.dataKeyId),
    index("plan_card_added_by_idx")
      .on(t.addedBy)
      .where(sql`${t.addedBy} IS NOT NULL`),
    check("plan_card_provider_valid", inList(t.provider, PAYMENT_PROVIDERS)),
    check("plan_card_brand_length", sql`char_length(${t.brand}) BETWEEN 1 AND 20`),
    check("plan_card_last4_digits", sql`${t.last4} ~ '^[0-9]{4}$'`),
    check(
      "plan_card_expires_month_valid",
      sql`${t.expiresMonth} IS NULL OR ${t.expiresMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`,
    ),
    check(
      "plan_card_token_with_key",
      sql`(${t.tokenCiphertext} IS NULL) = (${t.dataKeyId} IS NULL)`,
    ),
    check(
      "plan_card_on_file_has_token",
      sql`${t.removedAt} IS NOT NULL OR ${t.tokenCiphertext} IS NOT NULL`,
    ),
    check(
      "plan_card_removed_reason",
      sql`(${t.removedAt} IS NULL) = (${t.removedReason} IS NULL)
        AND (${t.removedReason} IS NULL OR ${inList(t.removedReason, CARD_REMOVAL_REASONS)})`,
    ),
  ],
);

export const CARD_SAVE_STATUSES = ["open", "saved", "failed"] as const;

/** One try at saving a card: single use, for the member who started it (research R4). */
export const cardSave = pgTable(
  "card_save",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider", { enum: PAYMENT_PROVIDERS }).notNull(),
    status: text("status", { enum: CARD_SAVE_STATUSES }).notNull().default("open"),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("card_save_workspace_idx").on(t.workspaceId),
    index("card_save_user_idx").on(t.userId),
    index("card_save_created_idx").on(t.createdAt),
    check("card_save_provider_valid", inList(t.provider, PAYMENT_PROVIDERS)),
    check("card_save_status_valid", inList(t.status, CARD_SAVE_STATUSES)),
    check("card_save_finished", sql`(${t.status} = 'open') = (${t.finishedAt} IS NULL)`),
  ],
);

/**
 * A day on which a house was created, changed plan, or was removed or restored (research R5).
 * Written by triggers. `propertyId` is not a foreign key: a purged house's days are still billed.
 */
export const propertyPlanChange = pgTable(
  "property_plan_change",
  {
    propertyId: uuid("property_id").notNull(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    plan: text("plan", { enum: PLANS }).notNull(),
    activeAfter: boolean("active_after").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.propertyId, t.day] }),
    index("property_plan_change_workspace_idx").on(t.workspaceId, t.day),
    check("property_plan_change_plan_valid", inList(t.plan, PLANS)),
  ],
);

/** The account's volume prices from a day on; null is the list price. Written by a trigger. */
export const workspacePriceChange = pgTable(
  "workspace_price_change",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    effectiveOn: date("effective_on").notNull(),
    proCents: integer("pro_cents"),
    businessCents: integer("business_cents"),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.effectiveOn] })],
);

/** One charge per account and month (FR-013). It outlives the account, without its ID. */
export const planCharge = pgTable(
  "plan_charge",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id").references(() => workspace.id, { onDelete: "set null" }),
    month: char("month", { length: 7 }).notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    totalCents: integer("total_cents").notNull(),
    status: text("status", { enum: CHARGE_STATES }).notNull().default("scheduled"),
    firstAttemptOn: date("first_attempt_on"),
    nextAttemptOn: date("next_attempt_on"),
    /** Days are not billed from here to the day before `resolvedOn` (B3). */
    failedOn: date("failed_on"),
    resolvedOn: date("resolved_on"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    receiptReference: text("receipt_reference"),
    cardBrand: text("card_brand"),
    cardLast4: char("card_last4", { length: 4 }),
    waivedBy: text("waived_by").references(() => user.id, { onDelete: "set null" }),
    waivedNote: text("waived_note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("plan_charge_workspace_month_uq").on(t.workspaceId, t.month),
    uniqueIndex("plan_charge_receipt_uq").on(t.receiptReference),
    index("plan_charge_due_idx")
      .on(t.status, t.nextAttemptOn)
      .where(sql`${t.status} IN ('scheduled', 'sent', 'declined')`),
    index("plan_charge_failed_idx")
      .on(t.workspaceId)
      .where(sql`${t.failedOn} IS NOT NULL AND ${t.resolvedOn} IS NULL`),
    index("plan_charge_waived_by_idx")
      .on(t.waivedBy)
      .where(sql`${t.waivedBy} IS NOT NULL`),
    check("plan_charge_month_valid", sql`${t.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check("plan_charge_currency_valid", sql`${t.currency} = 'USD'`),
    check("plan_charge_total_positive", sql`${t.totalCents} > 0`),
    check("plan_charge_status_valid", inList(t.status, CHARGE_STATES)),
    check(
      "plan_charge_next_attempt",
      sql`${t.status} NOT IN ('scheduled', 'declined') OR ${t.nextAttemptOn} IS NOT NULL`,
    ),
    check("plan_charge_failed_day", sql`${t.status} <> 'failed' OR ${t.failedOn} IS NOT NULL`),
    check(
      "plan_charge_paid_fields",
      sql`(${t.status} = 'paid') = (${t.paidAt} IS NOT NULL)
        AND (${t.status} = 'paid') = (${t.receiptReference} IS NOT NULL)`,
    ),
    check(
      "plan_charge_resolved_day",
      sql`(${t.status} IN ('paid', 'waived')) = (${t.resolvedOn} IS NOT NULL)`,
    ),
    check(
      "plan_charge_waived_note",
      sql`(${t.status} = 'waived') = (${t.waivedNote} IS NOT NULL)
        AND (${t.waivedNote} IS NULL OR char_length(${t.waivedNote}) BETWEEN 1 AND 200)`,
    ),
  ],
);

export const planChargeLine = pgTable(
  "plan_charge_line",
  {
    chargeId: uuid("charge_id")
      .notNull()
      .references(() => planCharge.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id").notNull(),
    /** Cleared when the account is purged. */
    propertyName: text("property_name").notNull(),
    plan: text("plan", { enum: PLANS }).notNull(),
    priceCents: integer("price_cents").notNull(),
    days: integer("days").notNull(),
    amountCents: integer("amount_cents").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.chargeId, t.propertyId, t.plan, t.priceCents] }),
    check("plan_charge_line_plan_valid", inList(t.plan, PLANS)),
    check("plan_charge_line_days_range", sql`${t.days} BETWEEN 1 AND 31`),
    check("plan_charge_line_amounts", sql`${t.priceCents} >= 0 AND ${t.amountCents} >= 0`),
  ],
);

export const planChargeAttempt = pgTable(
  "plan_charge_attempt",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    chargeId: uuid("charge_id")
      .notNull()
      .references(() => planCharge.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    cause: text("cause", { enum: ATTEMPT_CAUSES }).notNull(),
    /** Stored before the call (FR-014); null only when there was no card to charge. */
    orderNumber: text("order_number"),
    cardId: uuid("card_id").references(() => planCard.id, { onDelete: "set null" }),
    /** Null while the gateway has not confirmed how it ended. */
    result: text("result", { enum: ATTEMPT_RESULTS }),
    declineCode: text("decline_code"),
    gatewayReference: text("gateway_reference"),
    /** Where the charge was, for a try that does not follow the calendar. */
    previousStatus: text("previous_status", { enum: CHARGE_STATES }).notNull(),
    previousNextOn: date("previous_next_on"),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("plan_charge_attempt_number_uq").on(t.chargeId, t.number),
    uniqueIndex("plan_charge_attempt_order_uq").on(t.orderNumber),
    uniqueIndex("plan_charge_attempt_waiting_uq")
      .on(t.chargeId)
      .where(sql`${t.result} IS NULL`),
    index("plan_charge_attempt_card_idx")
      .on(t.cardId)
      .where(sql`${t.cardId} IS NOT NULL`),
    check("plan_charge_attempt_number_positive", sql`${t.number} > 0`),
    check("plan_charge_attempt_cause_valid", inList(t.cause, ATTEMPT_CAUSES)),
    check(
      "plan_charge_attempt_result_valid",
      sql`${t.result} IS NULL OR ${inList(t.result, ATTEMPT_RESULTS)}`,
    ),
    check("plan_charge_attempt_previous_valid", inList(t.previousStatus, CHARGE_STATES)),
    check(
      "plan_charge_attempt_order",
      sql`${t.orderNumber} IS NOT NULL OR ${t.result} IS NOT DISTINCT FROM 'no_card'`,
    ),
    check("plan_charge_attempt_confirmed", sql`(${t.result} IS NULL) = (${t.confirmedAt} IS NULL)`),
    check(
      "plan_charge_attempt_decline_code",
      sql`${t.declineCode} IS NULL OR char_length(${t.declineCode}) <= 20`,
    ),
  ],
);

/** The simulated gateway's own memory of its orders (research R3). No tenant data. */
export const simulatedGatewayOrder = pgTable(
  "simulated_gateway_order",
  {
    orderNumber: text("order_number").primaryKey(),
    amountCents: integer("amount_cents").notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    outcome: text("outcome", { enum: ["paid", "declined"] }).notNull(),
    answersAt: timestamp("answers_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("simulated_gateway_order_outcome", inList(t.outcome, ["paid", "declined"])),
    index("simulated_gateway_order_created_idx").on(t.createdAt),
  ],
);
