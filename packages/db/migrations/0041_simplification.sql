-- Spec 025: simplification (data-model.md). Staging data is synthetic; the founder allowed these
-- drops on 2026-12-08. One transaction: policies, triggers and CHECKs that read dropped columns go
-- first, then the row mappings, then the generated constraint, index and column drops, then the
-- tables, then the recreated constraints, and last the orphaned function and member writes.
--
-- 1. Objects that read columns this migration drops.
DROP POLICY chat_message_insert ON chat_message;--> statement-breakpoint
DROP POLICY agent_trace_update ON agent_trace;--> statement-breakpoint
DROP POLICY conversation_update ON conversation;--> statement-breakpoint
DROP TRIGGER assistant_settings_matches_property ON assistant_settings;--> statement-breakpoint
DROP TRIGGER assistant_instruction_version_matches_property ON assistant_instruction_version;--> statement-breakpoint
ALTER TABLE "conversation" DROP CONSTRAINT "conversation_done_consistent";--> statement-breakpoint
ALTER TABLE "conversation" DROP CONSTRAINT "conversation_taken_over_consistent";--> statement-breakpoint
ALTER TABLE "property" DROP CONSTRAINT "property_source_provider_valid";--> statement-breakpoint
ALTER TABLE "stay" DROP CONSTRAINT "stay_source_links";--> statement-breakpoint
ALTER TABLE "restricted_value" DROP CONSTRAINT "restricted_value_pms_source_field";--> statement-breakpoint
-- 2. Row mappings (data-model §1), before any CHECK is recreated. Every target is a value the
--    current CHECK already allows.
DELETE FROM "agent_trace" WHERE "copilot_run_id" IS NOT NULL;--> statement-breakpoint
UPDATE "agent_trace" SET "reason" = 'not_confident' WHERE "reason" IN ('draft_ready', 'taken_over');--> statement-breakpoint
UPDATE "agent_trace" SET "decision" = 'held' WHERE "decision" = 'drafted';--> statement-breakpoint
UPDATE "conversation" SET "needs_host_reason" = 'not_confident' WHERE "needs_host_reason" IN ('draft_ready', 'taken_over');--> statement-breakpoint
UPDATE "conversation" SET "status" = 'open' WHERE "status" = 'done';--> statement-breakpoint
DELETE FROM "chat_message" WHERE "author" = 'host';--> statement-breakpoint
DELETE FROM "assistant_settings" WHERE "property_id" IS NOT NULL;--> statement-breakpoint
UPDATE "assistant_test" SET "outcome" = 'held' WHERE "outcome" = 'draft';--> statement-breakpoint
UPDATE "property" SET "source" = 'manual' WHERE "source" IN ('pms', 'duplicate');--> statement-breakpoint
UPDATE "listing_content" SET "source" = 'listing_text' WHERE "source" IN ('pms', 'duplicate');--> statement-breakpoint
UPDATE "stay" SET "source" = 'manual' WHERE "source" = 'pms';--> statement-breakpoint
UPDATE "stay" SET "guest_details_source" = 'host' WHERE "guest_details_source" = 'pms';--> statement-breakpoint
-- Their import_item rows go with them (ON DELETE CASCADE).
DELETE FROM "import_run" WHERE "kind" = 'pms';--> statement-breakpoint
UPDATE "restricted_value" SET "source" = 'host' WHERE "source" = 'pms';--> statement-breakpoint
UPDATE "guide_item" SET "source" = 'listing' WHERE "source" = 'pms';--> statement-breakpoint
-- 3. Generated constraint, index and column drops.
ALTER TABLE "assistant_settings" DROP CONSTRAINT "assistant_settings_scope_uq";--> statement-breakpoint
ALTER TABLE "assistant_settings" DROP CONSTRAINT "assistant_settings_own_groups_valid";--> statement-breakpoint
ALTER TABLE "assistant_settings" DROP CONSTRAINT "assistant_settings_quiet_valid";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP CONSTRAINT "agent_trace_decision_valid";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP CONSTRAINT "agent_trace_subject";--> statement-breakpoint
ALTER TABLE "chat_message" DROP CONSTRAINT "chat_message_author_valid";--> statement-breakpoint
ALTER TABLE "conversation" DROP CONSTRAINT "conversation_status_valid";--> statement-breakpoint
ALTER TABLE "guide_item" DROP CONSTRAINT "guide_item_source_valid";--> statement-breakpoint
ALTER TABLE "import_run" DROP CONSTRAINT "import_run_kind_valid";--> statement-breakpoint
ALTER TABLE "workspace" DROP CONSTRAINT "workspace_platform_fee_bps_range";--> statement-breakpoint
ALTER TABLE "listing_content" DROP CONSTRAINT "listing_content_source_valid";--> statement-breakpoint
ALTER TABLE "property" DROP CONSTRAINT "property_pms_status_valid";--> statement-breakpoint
ALTER TABLE "property" DROP CONSTRAINT "property_source_valid";--> statement-breakpoint
ALTER TABLE "restricted_value" DROP CONSTRAINT "restricted_value_source_field_length";--> statement-breakpoint
ALTER TABLE "restricted_value" DROP CONSTRAINT "restricted_value_source_valid";--> statement-breakpoint
ALTER TABLE "stay" DROP CONSTRAINT "stay_source_valid";--> statement-breakpoint
ALTER TABLE "stay" DROP CONSTRAINT "stay_guest_details_source_valid";--> statement-breakpoint
ALTER TABLE "assistant_instruction_version" DROP CONSTRAINT "assistant_instruction_version_property_id_property_id_fk";--> statement-breakpoint
ALTER TABLE "assistant_settings" DROP CONSTRAINT "assistant_settings_property_id_property_id_fk";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP CONSTRAINT "agent_trace_copilot_run_id_copilot_run_id_fk";--> statement-breakpoint
ALTER TABLE "agent_trace" DROP CONSTRAINT "agent_trace_property_instruction_version_id_assistant_instruction_version_id_fk";--> statement-breakpoint
-- Property instruction versions go once no trace points at them (the immutable trigger blocks
-- updates only).
DELETE FROM "assistant_instruction_version" WHERE "property_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_trace" DROP CONSTRAINT "agent_trace_sent_by_user_id_fk";--> statement-breakpoint
ALTER TABLE "chat_message" DROP CONSTRAINT "chat_message_author_user_id_user_id_fk";--> statement-breakpoint
ALTER TABLE "conversation" DROP CONSTRAINT "conversation_done_by_user_id_fk";--> statement-breakpoint
ALTER TABLE "conversation" DROP CONSTRAINT "conversation_taken_over_by_user_id_fk";--> statement-breakpoint
ALTER TABLE "import_run" DROP CONSTRAINT "import_run_pms_connection_id_pms_connection_id_fk";--> statement-breakpoint
ALTER TABLE "property" DROP CONSTRAINT "property_pms_connection_id_pms_connection_id_fk";--> statement-breakpoint
ALTER TABLE "property" DROP CONSTRAINT "property_duplicated_from_id_property_id_fk";--> statement-breakpoint
ALTER TABLE "stay" DROP CONSTRAINT "stay_pms_connection_id_pms_connection_id_fk";--> statement-breakpoint
DROP INDEX "agent_trace_copilot_idx";--> statement-breakpoint
DROP INDEX "conversation_inbox_idx";--> statement-breakpoint
DROP INDEX "property_external_uq";--> statement-breakpoint
DROP INDEX "property_pms_connection_idx";--> statement-breakpoint
DROP INDEX "stay_pms_uid_uq";--> statement-breakpoint
DROP INDEX "assistant_instruction_version_scope_idx";--> statement-breakpoint
DROP INDEX "restricted_value_property_idx";--> statement-breakpoint
CREATE INDEX "assistant_instruction_version_scope_idx" ON "assistant_instruction_version" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "restricted_value_property_idx" ON "restricted_value" USING btree ("property_id");--> statement-breakpoint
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
ALTER TABLE "import_item" DROP COLUMN "external_id";--> statement-breakpoint
ALTER TABLE "import_run" DROP COLUMN "pms_connection_id";--> statement-breakpoint
ALTER TABLE "workspace" DROP COLUMN "platform_fee_bps";--> statement-breakpoint
ALTER TABLE "property" DROP COLUMN "source_provider";--> statement-breakpoint
ALTER TABLE "property" DROP COLUMN "pms_connection_id";--> statement-breakpoint
ALTER TABLE "property" DROP COLUMN "external_id";--> statement-breakpoint
ALTER TABLE "property" DROP COLUMN "pms_status";--> statement-breakpoint
ALTER TABLE "property" DROP COLUMN "duplicated_from_id";--> statement-breakpoint
ALTER TABLE "restricted_value" DROP COLUMN "source_field";--> statement-breakpoint
ALTER TABLE "stay" DROP COLUMN "pms_connection_id";--> statement-breakpoint
-- 4. Tables of the removed features (their policies, grants and triggers go with them).
DROP TABLE "agent_draft" CASCADE;--> statement-breakpoint
DROP TABLE "chat_held_notice" CASCADE;--> statement-breakpoint
DROP TABLE "conversation_presence" CASCADE;--> statement-breakpoint
DROP TABLE "experience" CASCADE;--> statement-breakpoint
DROP TABLE "experience_click_daily" CASCADE;--> statement-breakpoint
DROP TABLE "experience_destination" CASCADE;--> statement-breakpoint
DROP TABLE "experience_partner_reference" CASCADE;--> statement-breakpoint
DROP TABLE "experience_refresh" CASCADE;--> statement-breakpoint
DROP TABLE "explore_open_daily" CASCADE;--> statement-breakpoint
DROP TABLE "explore_settings" CASCADE;--> statement-breakpoint
DROP TABLE "assistant_suggestion_dismissal" CASCADE;--> statement-breakpoint
DROP TABLE "copilot_run" CASCADE;--> statement-breakpoint
DROP TABLE "pms_connection" CASCADE;--> statement-breakpoint
DROP TABLE "payment_event" CASCADE;--> statement-breakpoint
DROP TABLE "payment_order" CASCADE;--> statement-breakpoint
DROP TABLE "payment_refund" CASCADE;--> statement-breakpoint
DROP TABLE "payout_account" CASCADE;--> statement-breakpoint
-- 5. Recreated constraints.
ALTER TABLE "assistant_settings" ADD CONSTRAINT "assistant_settings_workspace_uq" UNIQUE("workspace_id");--> statement-breakpoint
ALTER TABLE "agent_trace" ADD CONSTRAINT "agent_trace_decision_valid" CHECK ("agent_trace"."decision" IN ('answered', 'held', 'pointer', 'greeting', 'paused'));--> statement-breakpoint
ALTER TABLE "agent_trace" ADD CONSTRAINT "agent_trace_subject" CHECK ((CASE WHEN "agent_trace"."conversation_id" IS NULL THEN 0 ELSE 1 END) + (CASE WHEN "agent_trace"."assistant_test_id" IS NULL THEN 0 ELSE 1 END) = 1);--> statement-breakpoint
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_author_valid" CHECK ("chat_message"."author" IN ('guest', 'assistant'));--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_status_valid" CHECK ("conversation"."status" IN ('open', 'needs_host'));--> statement-breakpoint
ALTER TABLE "guide_item" ADD CONSTRAINT "guide_item_source_valid" CHECK ("guide_item"."source" IN ('host', 'listing', 'document', 'interview', 'copy'));--> statement-breakpoint
ALTER TABLE "import_run" ADD CONSTRAINT "import_run_kind_valid" CHECK ("import_run"."kind" IN ('csv'));--> statement-breakpoint
ALTER TABLE "listing_content" ADD CONSTRAINT "listing_content_source_valid" CHECK ("listing_content"."source" IN ('listing_text', 'screenshot'));--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_source_valid" CHECK ("property"."source" IN ('manual', 'listing_text', 'csv'));--> statement-breakpoint
ALTER TABLE "restricted_value" ADD CONSTRAINT "restricted_value_source_valid" CHECK ("restricted_value"."source" IN ('host', 'copy'));--> statement-breakpoint
ALTER TABLE "stay" ADD CONSTRAINT "stay_source_valid" CHECK ("stay"."source" IN ('ical', 'manual'));--> statement-breakpoint
ALTER TABLE "stay" ADD CONSTRAINT "stay_source_links" CHECK (("stay"."source" = 'ical' AND "stay"."calendar_feed_id" IS NOT NULL AND "stay"."external_uid" IS NOT NULL)
        OR ("stay"."source" = 'manual' AND "stay"."calendar_feed_id" IS NULL));--> statement-breakpoint
ALTER TABLE "stay" ADD CONSTRAINT "stay_guest_details_source_valid" CHECK ("stay"."guest_details_source" IS NULL OR "stay"."guest_details_source" IN ('feed', 'host'));--> statement-breakpoint
-- 6. A function left without a trigger, and member writes no screen makes any more: guests and the
--    assistant write through the system connection, and members no longer reply, take over or mark
--    conversations done.
DROP FUNCTION conversation_presence_matches();--> statement-breakpoint
REVOKE INSERT ON chat_message FROM guidesk_app;--> statement-breakpoint
REVOKE UPDATE ON conversation FROM guidesk_app;
