-- Spec 025: simplification (data-model.md). Staging data is synthetic; the founder allowed these
-- drops on 2026-12-08. One transaction: policies and triggers that read dropped columns go first,
-- then the row mappings, then the generated drops, then the recreated constraints.
--
-- 1. Objects that read columns this migration drops.
DROP POLICY chat_message_insert ON chat_message;--> statement-breakpoint
DROP POLICY agent_trace_update ON agent_trace;--> statement-breakpoint
DROP POLICY conversation_update ON conversation;--> statement-breakpoint
DROP TRIGGER assistant_settings_matches_property ON assistant_settings;--> statement-breakpoint
DROP TRIGGER assistant_instruction_version_matches_property ON assistant_instruction_version;--> statement-breakpoint
ALTER TABLE "conversation" DROP CONSTRAINT "conversation_done_consistent";--> statement-breakpoint
ALTER TABLE "conversation" DROP CONSTRAINT "conversation_taken_over_consistent";--> statement-breakpoint
-- 2. Row mappings (data-model §1), before any CHECK is recreated.
DELETE FROM "agent_trace" WHERE "copilot_run_id" IS NOT NULL;--> statement-breakpoint
UPDATE "agent_trace" SET "reason" = 'not_confident' WHERE "reason" IN ('draft_ready', 'taken_over');--> statement-breakpoint
UPDATE "agent_trace" SET "decision" = 'held' WHERE "decision" = 'drafted';--> statement-breakpoint
UPDATE "conversation" SET "needs_host_reason" = 'not_confident' WHERE "needs_host_reason" IN ('draft_ready', 'taken_over');--> statement-breakpoint
UPDATE "conversation" SET "status" = 'open' WHERE "status" = 'done';--> statement-breakpoint
DELETE FROM "chat_message" WHERE "author" = 'host';--> statement-breakpoint
DELETE FROM "assistant_settings" WHERE "property_id" IS NOT NULL;--> statement-breakpoint
UPDATE "assistant_test" SET "outcome" = 'held' WHERE "outcome" = 'draft';--> statement-breakpoint
-- 3. Generated drops and recreated constraints.
ALTER TABLE "assistant_settings" DROP CONSTRAINT "assistant_settings_scope_uq";--> statement-breakpoint
ALTER TABLE "assistant_settings" DROP CONSTRAINT "assistant_settings_own_groups_valid";--> statement-breakpoint
ALTER TABLE "assistant_settings" DROP CONSTRAINT "assistant_settings_quiet_valid";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP CONSTRAINT "agent_trace_decision_valid";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP CONSTRAINT "agent_trace_subject";--> statement-breakpoint
ALTER TABLE "chat_message" DROP CONSTRAINT "chat_message_author_valid";--> statement-breakpoint
ALTER TABLE "conversation" DROP CONSTRAINT "conversation_status_valid";--> statement-breakpoint
ALTER TABLE "assistant_instruction_version" DROP CONSTRAINT "assistant_instruction_version_property_id_property_id_fk";
--> statement-breakpoint
ALTER TABLE "assistant_settings" DROP CONSTRAINT "assistant_settings_property_id_property_id_fk";
--> statement-breakpoint
ALTER TABLE "agent_trace" DROP CONSTRAINT "agent_trace_copilot_run_id_copilot_run_id_fk";
--> statement-breakpoint
ALTER TABLE "agent_trace" DROP CONSTRAINT "agent_trace_property_instruction_version_id_assistant_instruction_version_id_fk";
--> statement-breakpoint
-- Property instruction versions go once no trace points at them (the immutable trigger blocks
-- updates only).
DELETE FROM "assistant_instruction_version" WHERE "property_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_trace" DROP CONSTRAINT "agent_trace_sent_by_user_id_fk";
--> statement-breakpoint
ALTER TABLE "chat_message" DROP CONSTRAINT "chat_message_author_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "conversation" DROP CONSTRAINT "conversation_done_by_user_id_fk";
--> statement-breakpoint
ALTER TABLE "conversation" DROP CONSTRAINT "conversation_taken_over_by_user_id_fk";
--> statement-breakpoint
DROP INDEX "agent_trace_copilot_idx";--> statement-breakpoint
DROP INDEX "conversation_inbox_idx";--> statement-breakpoint
DROP INDEX "assistant_instruction_version_scope_idx";--> statement-breakpoint
CREATE INDEX "assistant_instruction_version_scope_idx" ON "assistant_instruction_version" USING btree ("workspace_id");--> statement-breakpoint
ALTER TABLE "assistant_instruction_version" DROP COLUMN "property_id";--> statement-breakpoint
ALTER TABLE "assistant_settings" DROP COLUMN "property_id";--> statement-breakpoint
ALTER TABLE "assistant_settings" DROP COLUMN "autonomy";--> statement-breakpoint
ALTER TABLE "assistant_settings" DROP COLUMN "quiet_enabled";--> statement-breakpoint
ALTER TABLE "assistant_settings" DROP COLUMN "quiet_start";--> statement-breakpoint
ALTER TABLE "assistant_settings" DROP COLUMN "quiet_end";--> statement-breakpoint
ALTER TABLE "assistant_settings" DROP COLUMN "own_groups";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP COLUMN "copilot_run_id";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP COLUMN "autonomy";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP COLUMN "autonomy_source";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP COLUMN "quiet_hours";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP COLUMN "property_instruction_version_id";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP COLUMN "sent_by";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP COLUMN "edited";--> statement-breakpoint
ALTER TABLE "chat_message" DROP COLUMN "author_user_id";--> statement-breakpoint
ALTER TABLE "conversation" DROP COLUMN "done_at";--> statement-breakpoint
ALTER TABLE "conversation" DROP COLUMN "done_by";--> statement-breakpoint
ALTER TABLE "conversation" DROP COLUMN "taken_over_by";--> statement-breakpoint
ALTER TABLE "conversation" DROP COLUMN "taken_over_at";--> statement-breakpoint
DROP TABLE "agent_draft" CASCADE;--> statement-breakpoint
DROP TABLE "chat_held_notice" CASCADE;--> statement-breakpoint
DROP TABLE "conversation_presence" CASCADE;--> statement-breakpoint
DROP TABLE "assistant_suggestion_dismissal" CASCADE;--> statement-breakpoint
DROP TABLE "copilot_run" CASCADE;--> statement-breakpoint
ALTER TABLE "assistant_settings" ADD CONSTRAINT "assistant_settings_workspace_uq" UNIQUE("workspace_id");--> statement-breakpoint
ALTER TABLE "agent_trace" ADD CONSTRAINT "agent_trace_decision_valid" CHECK ("agent_trace"."decision" IN ('answered', 'held', 'pointer', 'greeting', 'paused'));--> statement-breakpoint
ALTER TABLE "agent_trace" ADD CONSTRAINT "agent_trace_subject" CHECK ((CASE WHEN "agent_trace"."conversation_id" IS NULL THEN 0 ELSE 1 END) + (CASE WHEN "agent_trace"."assistant_test_id" IS NULL THEN 0 ELSE 1 END) = 1);--> statement-breakpoint
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_author_valid" CHECK ("chat_message"."author" IN ('guest', 'assistant'));--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_status_valid" CHECK ("conversation"."status" IN ('open', 'needs_host'));--> statement-breakpoint
-- 4. Functions left without a trigger, and member writes no screen makes any more: guests and the
--    assistant write through the system connection, and members no longer reply, take over or mark
--    conversations done.
DROP FUNCTION conversation_presence_matches();--> statement-breakpoint
REVOKE INSERT ON chat_message FROM guidesk_app;--> statement-breakpoint
REVOKE UPDATE ON conversation FROM guidesk_app;
