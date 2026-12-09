import { ADMIN_ACTIONS, ADMIN_SNAPSHOT_MAX_BYTES, ADMIN_TARGET_KINDS } from "@guidesk/domain";
import { sql } from "drizzle-orm";
import { check, index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { createdAt } from "./columns.js";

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
