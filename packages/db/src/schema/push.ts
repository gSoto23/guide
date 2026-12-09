/**
 * Members' web push subscriptions (feature 006 data model, kept by spec 025). RLS and grants are in
 * migration 0029.
 */
import { sql } from "drizzle-orm";
import { check, index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { createdAt } from "./columns.js";

export const pushSubscription = pgTable(
  "push_subscription",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    device: text("device").notNull(),
    createdAt: createdAt(),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("push_subscription_endpoint_uq").on(t.endpoint),
    index("push_subscription_user_idx").on(t.userId),
    check(
      "push_subscription_endpoint_https",
      sql`${t.endpoint} LIKE 'https://%' AND char_length(${t.endpoint}) <= 2048`,
    ),
    check("push_subscription_device_len", sql`char_length(${t.device}) BETWEEN 1 AND 60`),
  ],
);
