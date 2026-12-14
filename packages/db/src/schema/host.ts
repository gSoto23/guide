import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { agentTrace } from "./chat.js";
import { inList } from "./columns.js";
import { guideItem, guideSection } from "./guides.js";
import { property } from "./properties.js";
import { workspace } from "./tenancy.js";

export const QUESTION_OUTCOMES = ["saved", "discarded"] as const;

/**
 * How the host resolved one question the chat could not answer (spec 032a FR-026, research R1).
 * One row per question, never changed: the app role may only read and insert (migration 0061).
 */
export const questionResolution = pgTable(
  "question_resolution",
  {
    traceId: uuid("trace_id")
      .primaryKey()
      .references(() => agentTrace.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    outcome: text("outcome", { enum: QUESTION_OUTCOMES }).notNull(),
    /** The block and text item the answer went into; null when discarded or later deleted. */
    sectionId: uuid("section_id").references(() => guideSection.id, { onDelete: "set null" }),
    itemId: uuid("item_id").references(() => guideItem.id, { onDelete: "set null" }),
    published: boolean("published").notNull().default(false),
    resolvedBy: text("resolved_by").references(() => user.id, { onDelete: "set null" }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("question_resolution_workspace_idx").on(t.workspaceId, t.resolvedAt.desc()),
    index("question_resolution_section_idx")
      .on(t.sectionId)
      .where(sql`${t.sectionId} IS NOT NULL`),
    index("question_resolution_item_idx")
      .on(t.itemId)
      .where(sql`${t.itemId} IS NOT NULL`),
    index("question_resolution_resolved_by_idx")
      .on(t.resolvedBy)
      .where(sql`${t.resolvedBy} IS NOT NULL`),
    check("question_resolution_outcome_valid", inList(t.outcome, QUESTION_OUTCOMES)),
    check(
      "question_resolution_discard_is_bare",
      sql`${t.outcome} = 'saved' OR (${t.sectionId} IS NULL AND ${t.itemId} IS NULL AND NOT ${t.published})`,
    ),
  ],
);

/**
 * A house's own channel for extras requests (spec 032a Q6, research R6): each field, when set,
 * replaces the workspace's (`workspace_contact`) for that house's requests only. Clearing both
 * deletes the row. Owners and admins write it (migration 0061).
 */
export const propertyExtrasContact = pgTable(
  "property_extras_contact",
  {
    propertyId: uuid("property_id")
      .primaryKey()
      .references(() => property.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    whatsappNumber: text("whatsapp_number"),
    email: text("email"),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("property_extras_contact_workspace_idx").on(t.workspaceId),
    index("property_extras_contact_updated_by_idx")
      .on(t.updatedBy)
      .where(sql`${t.updatedBy} IS NOT NULL`),
    check(
      "property_extras_contact_whatsapp_valid",
      sql`${t.whatsappNumber} IS NULL OR ${t.whatsappNumber} ~ '^[0-9]{8,15}$'`,
    ),
    check(
      "property_extras_contact_email_valid",
      sql`${t.email} IS NULL OR (char_length(${t.email}) <= 254 AND position('@' in ${t.email}) > 1)`,
    ),
    check(
      "property_extras_contact_not_empty",
      sql`${t.whatsappNumber} IS NOT NULL OR ${t.email} IS NOT NULL`,
    ),
  ],
);
