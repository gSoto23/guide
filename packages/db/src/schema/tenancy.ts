/**
 * Tenancy tables (spec 001 data model §3, T036). RLS policies, the zero-owner guard, and helper
 * functions live in the custom migration that follows the generated one.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth.js";

/** The plans (kept in step with `PLANS` in @guidesk/domain by a test). Spec 034a: one per house. */
export const PLAN_VALUES = ["free", "pro", "business"] as const;
/** The plans a house can take after the account's Free houses (spec 034a FR-003). */
export const PAID_PLAN_VALUES = ["pro", "business"] as const;

export const workspace = pgTable(
  "workspace",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    // Kept for history; cleared when that account is purged (FR-028), never blocking it.
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    status: text("status", { enum: ["active", "pending_deletion"] })
      .notNull()
      .default("active"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    purgeAfter: timestamp("purge_after", { withTimezone: true }),
    /**
     * When staff last changed the houses' plans, the prices, the extra-house plan or the reply cap
     * (spec 034a); the A7 save compares it to refuse a stale page.
     */
    planChangedAt: timestamp("plan_changed_at", { withTimezone: true }),
    /** Staff's last note about the plans; returned only by the admin API (spec 027). */
    planNote: text("plan_note"),
    /** A custom monthly AI reply cap set by Guidesk (feature 011 FR-003); null uses the plans. */
    aiReplyMonthlyLimit: integer("ai_reply_monthly_limit"),
    /** Spec 034a: volume prices per house per month in USD cents; null is the list price. */
    proPriceCents: integer("pro_price_cents"),
    businessPriceCents: integer("business_price_cents"),
    /** Spec 034a: the plan of houses added after the 2 Free ones; null when none can be added. */
    extraPropertyPlan: text("extra_property_plan", { enum: PAID_PLAN_VALUES }),
    /** Spec 034b: the first billing month (`YYYY-MM`) its owner was last told about (B1). */
    billingNoticeMonth: char("billing_notice_month", { length: 7 }),
    /** Feature 003 pilot overrides (data model §5): daily guide AI requests and media storage. */
    guideAiDailyLimit: integer("guide_ai_daily_limit"),
    mediaStorageLimitMb: integer("media_storage_limit_mb"),
    /** Feature 005 pilot budgets (FR-028): assistant replies and drafts per day. */
    chatDailyLimit: integer("chat_daily_limit").notNull().default(1000),
    chatPropertyDailyLimit: integer("chat_property_daily_limit").notNull().default(200),
    /**
     * Feature 014: synthetic data, made by staff from the admin portal since spec 027. Only the
     * admin API reads it (the «Demostración» status); the pilot report leaves these workspaces out.
     */
    demo: boolean("demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("workspace_name_length", sql`char_length(${t.name}) BETWEEN 1 AND 80`),
    check("workspace_status_valid", sql`${t.status} IN ('active', 'pending_deletion')`),
    check(
      "workspace_plan_note_length",
      sql`${t.planNote} IS NULL OR char_length(${t.planNote}) BETWEEN 1 AND 200`,
    ),
    check(
      "workspace_ai_reply_monthly_limit_positive",
      sql`${t.aiReplyMonthlyLimit} IS NULL OR ${t.aiReplyMonthlyLimit} > 0`,
    ),
    check(
      "workspace_pro_price_range",
      sql`${t.proPriceCents} IS NULL OR ${t.proPriceCents} BETWEEN 0 AND 100000`,
    ),
    check(
      "workspace_business_price_range",
      sql`${t.businessPriceCents} IS NULL OR ${t.businessPriceCents} BETWEEN 0 AND 100000`,
    ),
    check(
      "workspace_extra_property_plan_valid",
      sql`${t.extraPropertyPlan} IS NULL OR ${t.extraPropertyPlan} IN ('pro', 'business')`,
    ),
    check(
      "workspace_guide_ai_daily_limit_positive",
      sql`${t.guideAiDailyLimit} IS NULL OR ${t.guideAiDailyLimit} > 0`,
    ),
    check(
      "workspace_media_storage_limit_positive",
      sql`${t.mediaStorageLimitMb} IS NULL OR ${t.mediaStorageLimitMb} > 0`,
    ),
    index("workspace_created_by_idx").on(t.createdBy),
  ],
);

export const membership = pgTable(
  "membership",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "admin", "agent"] }).notNull(),
    invitedBy: text("invited_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("membership_workspace_user_uq").on(t.workspaceId, t.userId),
    // Exactly one owner per workspace (FR-016); a deferred trigger prevents zero owners.
    uniqueIndex("membership_one_owner_uq")
      .on(t.workspaceId)
      .where(sql`${t.role} = 'owner'`),
    index("membership_user_idx").on(t.userId),
    check("membership_role_valid", sql`${t.role} IN ('owner', 'admin', 'agent')`),
  ],
);

/**
 * Invitations (US3, data model §3). The token appears only in the email link; only its SHA-256
 * hash is stored. Acceptance goes through the accept_invitation() function (research R4).
 */
export const invitation = pgTable(
  "invitation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role", { enum: ["admin", "agent"] }).notNull(),
    tokenHash: text("token_hash").notNull(),
    status: text("status", { enum: ["pending", "accepted", "revoked", "expired"] })
      .notNull()
      .default("pending"),
    invitedBy: text("invited_by").references(() => user.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    sendCount: integer("send_count").notNull().default(1),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }).notNull().defaultNow(),
    acceptedBy: text("accepted_by").references(() => user.id, { onDelete: "set null" }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("invitation_token_hash_uq").on(t.tokenHash),
    // One open invitation per workspace and email (data model §3).
    uniqueIndex("invitation_pending_email_uq")
      .on(t.workspaceId, t.email)
      .where(sql`${t.status} = 'pending'`),
    index("invitation_workspace_idx").on(t.workspaceId, t.createdAt),
    check("invitation_role_valid", sql`${t.role} IN ('admin', 'agent')`),
    check(
      "invitation_status_valid",
      sql`${t.status} IN ('pending', 'accepted', 'revoked', 'expired')`,
    ),
    check("invitation_email_normalized", sql`${t.email} = lower(btrim(${t.email}))`),
  ],
);

/**
 * Spec 026: how guests reach the workspace for extras requests, and the host's urgent phone (data
 * model, migration 0044). Writes go through `workspace_contact_upsert` (owner or admin).
 */
export const workspaceContact = pgTable(
  "workspace_contact",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    whatsappNumber: text("whatsapp_number"),
    whatsappEnabled: boolean("whatsapp_enabled").notNull().default(false),
    email: text("email"),
    emailEnabled: boolean("email_enabled").notNull().default(false),
    urgentPhone: text("urgent_phone"),
    version: integer("version").notNull().default(1),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("workspace_contact_workspace_uq").on(t.workspaceId),
    check(
      "workspace_contact_whatsapp_valid",
      sql`${t.whatsappNumber} IS NULL OR ${t.whatsappNumber} ~ '^[0-9]{8,15}$'`,
    ),
    check(
      "workspace_contact_whatsapp_enabled",
      sql`NOT ${t.whatsappEnabled} OR ${t.whatsappNumber} IS NOT NULL`,
    ),
    check(
      "workspace_contact_email_valid",
      sql`${t.email} IS NULL OR (char_length(${t.email}) <= 254 AND position('@' in ${t.email}) > 1)`,
    ),
    check("workspace_contact_email_enabled", sql`NOT ${t.emailEnabled} OR ${t.email} IS NOT NULL`),
    check(
      "workspace_contact_urgent_phone_valid",
      sql`${t.urgentPhone} IS NULL OR ${t.urgentPhone} ~ '^[0-9]{8,15}$'`,
    ),
  ],
);
