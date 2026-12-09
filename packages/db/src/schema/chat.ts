/**
 * The in-guide chat (feature 005 data model §1–§3, spec 025): conversations, messages, the
 * assistant's traces, and daily usage. RLS policies, grants, and the member trace view live in migration
 * 0024. No table holds guest contact data; the chat cookie is stored only as a hash.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import {
  ANSWER_KIND_VALUES,
  ASSISTANT_TONES,
  assistantInstructionVersion,
  assistantTest,
} from "./assistant.js";
import { createdAt, inList } from "./columns.js";
import { guideVersion } from "./guides.js";
import { property } from "./properties.js";
import { stay } from "./stays.js";
import { workspace } from "./tenancy.js";

export const CONVERSATION_STATUSES = ["open", "needs_host"] as const;
export const NEEDS_HOST_REASON_VALUES = [
  "emergency",
  "malfunction",
  "complaint",
  "money",
  "reservation_change",
  "legal",
  "not_confident",
  "check_failed",
  "limit",
  // Feature 011: the month's AI replies are used up.
  "monthly_limit",
  "unavailable",
] as const;
export const MESSAGE_AUTHORS = ["guest", "assistant"] as const;
export const MESSAGE_KINDS = [
  "text",
  "holding",
  "emergency",
  "pointer",
  "greeting",
  "pause",
] as const;
export const TRACE_DECISIONS = ["answered", "held", "pointer", "greeting", "paused"] as const;

export const conversation = pgTable(
  "conversation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => property.id, { onDelete: "cascade" }),
    stayId: uuid("stay_id").references(() => stay.id, { onDelete: "set null" }),
    cookieHash: text("cookie_hash").notNull(),
    status: text("status", { enum: CONVERSATION_STATUSES }).notNull().default("open"),
    needsHostReason: text("needs_host_reason", { enum: NEEDS_HOST_REASON_VALUES }),
    language: text("language", { enum: ["es", "en"] }).notNull(),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    lastNotifiedAt: timestamp("last_notified_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("conversation_device_uq").on(t.propertyId, t.cookieHash),
    index("conversation_property_status_idx").on(t.propertyId, t.status, t.lastMessageAt),
    index("conversation_workspace_idx").on(t.workspaceId),
    // Feature 018: the stay view and calendar marks read a stay's conversations.
    index("conversation_stay_idx").on(t.stayId),
    check("conversation_cookie_hash_format", sql`${t.cookieHash} ~ '^[0-9a-f]{64}$'`),
    check("conversation_status_valid", inList(t.status, CONVERSATION_STATUSES)),
    check(
      "conversation_reason_consistent",
      sql`(${t.status} = 'needs_host') = (${t.needsHostReason} IS NOT NULL)`,
    ),
  ],
);

export const chatMessage = pgTable(
  "chat_message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    seq: bigint("seq", { mode: "number" }).notNull(),
    author: text("author", { enum: MESSAGE_AUTHORS }).notNull(),
    kind: text("kind", { enum: MESSAGE_KINDS }).notNull().default("text"),
    body: text("body").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>(),
    clientId: text("client_id"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("chat_message_seq_uq").on(t.conversationId, t.seq),
    uniqueIndex("chat_message_client_uq")
      .on(t.conversationId, t.clientId)
      .where(sql`${t.clientId} IS NOT NULL`),
    index("chat_message_workspace_idx").on(t.workspaceId),
    check("chat_message_body_length", sql`char_length(${t.body}) BETWEEN 1 AND 4000`),
    check("chat_message_author_valid", inList(t.author, MESSAGE_AUTHORS)),
    check("chat_message_kind_valid", inList(t.kind, MESSAGE_KINDS)),
  ],
);

export const agentTrace = pgTable(
  "agent_trace",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    /** Null for "test the assistant" traces (feature 007 research R13). */
    conversationId: uuid("conversation_id").references(() => conversation.id, {
      onDelete: "cascade",
    }),
    assistantTestId: uuid("assistant_test_id").references(() => assistantTest.id, {
      onDelete: "cascade",
    }),
    guestMessageId: uuid("guest_message_id").references((): AnyPgColumn => chatMessage.id, {
      onDelete: "set null",
    }),
    replyMessageId: uuid("reply_message_id").references((): AnyPgColumn => chatMessage.id, {
      onDelete: "set null",
    }),
    classification: jsonb("classification").$type<Record<string, unknown>>(),
    decision: text("decision", { enum: TRACE_DECISIONS }).notNull(),
    reason: text("reason", { enum: NEEDS_HOST_REASON_VALUES }),
    /** Feature 007 (FR-020): the settings that applied. */
    answerKind: text("answer_kind", { enum: ANSWER_KIND_VALUES }),
    tone: text("tone", { enum: ASSISTANT_TONES }),
    workspaceInstructionVersionId: uuid("workspace_instruction_version_id").references(
      () => assistantInstructionVersion.id,
      { onDelete: "no action" },
    ),
    guideVersionId: uuid("guide_version_id").references(() => guideVersion.id, {
      onDelete: "set null",
    }),
    sectionIds: uuid("section_ids")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    checks: jsonb("checks").$type<{ check: string; passed: boolean }[]>().notNull().default([]),
    model: text("model"),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
    costUsdMicros: bigint("cost_usd_micros", { mode: "number" }).notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    index("agent_trace_conversation_idx").on(t.conversationId),
    index("agent_trace_created_idx").on(t.createdAt),
    // Feature 010 (research R5): period reads per workspace for guest questions.
    index("agent_trace_workspace_created_idx")
      .on(t.workspaceId, t.createdAt)
      .where(sql`${t.conversationId} IS NOT NULL`),
    index("agent_trace_test_idx").on(t.assistantTestId),
    check("agent_trace_decision_valid", inList(t.decision, TRACE_DECISIONS)),
    check(
      "agent_trace_subject",
      sql`(CASE WHEN ${t.conversationId} IS NULL THEN 0 ELSE 1 END) + (CASE WHEN ${t.assistantTestId} IS NULL THEN 0 ELSE 1 END) = 1`,
    ),
  ],
);

export const chatUsageDaily = pgTable(
  "chat_usage_daily",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => property.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    replies: integer("replies").notNull().default(0),
    costUsdMicros: bigint("cost_usd_micros", { mode: "number" }).notNull().default(0),
    limitNotifiedAt: timestamp("limit_notified_at", { withTimezone: true }),
    /** Feature 019: replies of the day paid from a top-up (never more than `replies`). */
    topUpReplies: integer("top_up_replies").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.propertyId, t.day] }),
    index("chat_usage_daily_workspace_idx").on(t.workspaceId, t.day),
  ],
);
