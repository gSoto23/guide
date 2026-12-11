import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { agentTrace } from "./chat.js";
import { inList } from "./columns.js";
import { guideItem, guideSection } from "./guides.js";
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
