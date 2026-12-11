CREATE TABLE "question_resolution" (
	"trace_id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"outcome" text NOT NULL,
	"section_id" uuid,
	"item_id" uuid,
	"published" boolean DEFAULT false NOT NULL,
	"resolved_by" text,
	"resolved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "question_resolution_outcome_valid" CHECK ("question_resolution"."outcome" IN ('saved', 'discarded')),
	CONSTRAINT "question_resolution_discard_is_bare" CHECK ("question_resolution"."outcome" = 'saved' OR ("question_resolution"."section_id" IS NULL AND "question_resolution"."item_id" IS NULL AND NOT "question_resolution"."published"))
);
--> statement-breakpoint
ALTER TABLE "question_resolution" ADD CONSTRAINT "question_resolution_trace_id_agent_trace_id_fk" FOREIGN KEY ("trace_id") REFERENCES "public"."agent_trace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_resolution" ADD CONSTRAINT "question_resolution_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_resolution" ADD CONSTRAINT "question_resolution_section_id_guide_section_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."guide_section"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_resolution" ADD CONSTRAINT "question_resolution_item_id_guide_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."guide_item"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_resolution" ADD CONSTRAINT "question_resolution_resolved_by_user_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "question_resolution_workspace_idx" ON "question_resolution" USING btree ("workspace_id","resolved_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "question_resolution_section_idx" ON "question_resolution" USING btree ("section_id") WHERE "question_resolution"."section_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "question_resolution_item_idx" ON "question_resolution" USING btree ("item_id") WHERE "question_resolution"."item_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "question_resolution_resolved_by_idx" ON "question_resolution" USING btree ("resolved_by") WHERE "question_resolution"."resolved_by" IS NOT NULL;--> statement-breakpoint
-- Row-level security and grants for spec 032a (data model).
--
-- * question_resolution: every member of the request's workspace reads it (Preguntas). A member
--   with a role there may record a discard; only owners and admins of an active workspace
--   (app_can_manage_assistant, 0027) may record a save, since a save edits the guide. The trace
--   must belong to the same workspace. No UPDATE or DELETE grant: a resolution never changes
--   (spec AC-SEC-005), and it goes with its trace (cascade).
ALTER TABLE question_resolution ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE question_resolution FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY question_resolution_system ON question_resolution FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY question_resolution_read ON question_resolution FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IS NOT NULL);
--> statement-breakpoint
CREATE POLICY question_resolution_insert ON question_resolution FOR INSERT TO guidesk_app
  WITH CHECK (
    workspace_id = app_current_workspace_id()
    AND app_current_workspace_role() IS NOT NULL
    AND (outcome = 'discarded' OR app_can_manage_assistant(workspace_id))
    AND EXISTS (
      SELECT 1 FROM public.agent_trace t
       WHERE t.id = trace_id AND t.workspace_id = question_resolution.workspace_id
    )
  );
--> statement-breakpoint
GRANT SELECT, INSERT ON question_resolution TO guidesk_app;
