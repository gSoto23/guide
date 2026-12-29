import { ADMIN_ACTIONS, ADMIN_SNAPSHOT_MAX_BYTES, ADMIN_TARGET_KINDS } from "@guidesk/domain";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { createdAt } from "./columns.js";
import { workspace } from "./tenancy.js";

/** How long an invitation to be an administrator can be accepted (spec 039, D1 review). */
export const STAFF_INVITATION_DAYS = 7;

/** How long one support access lasts (spec 046 FR-C01). */
export const SUPPORT_ACCESS_MINUTES = 60;
/** How a support access ended; one past its time without a write is read as expired. */
export const SUPPORT_END_REASONS = ["exit", "replaced", "staff_removed", "expired"] as const;

/**
 * The admin audit log (spec 027 data model §1, SEC-27): one row per staff write, in the write's
 * transaction. Append-only: a trigger refuses UPDATE and DELETE, and the application role has
 * neither grant (0046). `before` and `after` come from `adminSnapshot`, which masks restricted
 * keys.
 */
export const adminAction = pgTable(
  "admin_action",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    staffUserId: text("staff_user_id").references(() => user.id, { onDelete: "set null" }),
    // The domain's vocabulary types the columns; the check keeps the format only, so a later
    // action needs no migration.
    action: text("action", { enum: ADMIN_ACTIONS }).notNull(),
    targetKind: text("target_kind", { enum: ADMIN_TARGET_KINDS }).notNull(),
    targetId: text("target_id").notNull(),
    /** Set for business, offer, access and image actions: a business's history is one read. */
    businessId: uuid("business_id"),
    before: jsonb("before"),
    after: jsonb("after"),
    createdAt: createdAt(),
  },
  (t) => [
    index("admin_action_business_idx").on(t.businessId, t.createdAt),
    index("admin_action_target_idx").on(t.targetKind, t.targetId, t.createdAt),
    index("admin_action_created_idx").on(t.createdAt),
    // A user delete sets the column to null (spec 027 review D-02): found by index, not a scan.
    index("admin_action_staff_idx")
      .on(t.staffUserId)
      .where(sql`${t.staffUserId} IS NOT NULL`),
    check("admin_action_action_format", sql`${t.action} ~ '^[a-z_]+\\.[a-z_]+$'`),
    check("admin_action_target_length", sql`char_length(${t.targetId}) BETWEEN 1 AND 64`),
    check(
      "admin_action_before_size",
      sql`${t.before} IS NULL OR octet_length(${t.before}::text) <= ${sql.raw(String(ADMIN_SNAPSHOT_MAX_BYTES))}`,
    ),
    check(
      "admin_action_after_size",
      sql`${t.after} IS NULL OR octet_length(${t.after}::text) <= ${sql.raw(String(ADMIN_SNAPSHOT_MAX_BYTES))}`,
    ),
  ],
);

/**
 * Invitations to be a Guidesk administrator (spec 039, D1). The master adds an email; the first
 * admin request from an account with that verified email, within 7 days, makes it staff. Owner only:
 * RLS forced and no grant or policy for the request role.
 */
export const staffInvitation = pgTable(
  "staff_invitation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    status: text("status", { enum: ["pending", "accepted", "removed"] })
      .notNull()
      .default("pending"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedUserId: text("accepted_user_id").references(() => user.id, { onDelete: "set null" }),
    removedAt: timestamp("removed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("staff_invitation_one_pending")
      .on(t.email)
      .where(sql`${t.status} = 'pending'`),
    check("staff_invitation_status_valid", sql`${t.status} IN ('pending', 'accepted', 'removed')`),
    check(
      "staff_invitation_email_format",
      sql`${t.email} = lower(${t.email}) AND char_length(${t.email}) BETWEEN 3 AND 254 AND position('@' IN ${t.email}) > 1`,
    ),
  ],
);

/**
 * A Guidesk administrator's support access to one host workspace (spec 046 part C, ADR-0018). Never
 * a membership: the guard and RLS read this row on every request (open, unexpired, still staff,
 * active workspace). Owner only: RLS forced and no grant or policy for the request role; the
 * request reaches it through security-definer functions.
 */
export const supportAccess = pgTable(
  "support_access",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    staffUserId: text("staff_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endReason: text("end_reason", { enum: SUPPORT_END_REASONS }),
    /** Set by the audit trigger on the first support write (FR-C21). */
    changed: boolean("changed").notNull().default(false),
    /** The houses those writes touched, for the owner's email (FR-C23); set by the same trigger. */
    changedPropertyIds: uuid("changed_property_ids")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    /** The tables of writes with no house (shared blocks and their content), for the same email. */
    changedOutside: text("changed_outside")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Stamped in the transaction that queues the owner's email (FR-C23). */
    ownerNotifiedAt: timestamp("owner_notified_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("support_access_one_open")
      .on(t.staffUserId)
      .where(sql`${t.endedAt} IS NULL`),
    index("support_access_workspace_idx").on(t.workspaceId, t.openedAt),
    index("support_access_sweep_idx")
      .on(t.expiresAt)
      .where(sql`${t.endedAt} IS NULL`),
    check("support_access_reason_length", sql`char_length(${t.reason}) BETWEEN 3 AND 200`),
    check(
      "support_access_expiry",
      sql`${t.expiresAt} > ${t.openedAt} AND ${t.expiresAt} <= ${t.openedAt} + interval '60 minutes'`,
    ),
    check(
      "support_access_end_reason_valid",
      sql`${t.endReason} IS NULL OR ${t.endReason} IN ('exit', 'replaced', 'staff_removed', 'expired')`,
    ),
    check(
      "support_access_ended_consistent",
      sql`(${t.endedAt} IS NULL) = (${t.endReason} IS NULL)`,
    ),
  ],
);
