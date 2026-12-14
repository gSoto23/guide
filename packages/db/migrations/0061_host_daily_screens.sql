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
CREATE TABLE "property_extras_contact" (
	"property_id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"whatsapp_number" text,
	"email" text,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "property_extras_contact_whatsapp_valid" CHECK ("property_extras_contact"."whatsapp_number" IS NULL OR "property_extras_contact"."whatsapp_number" ~ '^[0-9]{8,15}$'),
	CONSTRAINT "property_extras_contact_email_valid" CHECK ("property_extras_contact"."email" IS NULL OR (char_length("property_extras_contact"."email") <= 254 AND position('@' in "property_extras_contact"."email") > 1)),
	CONSTRAINT "property_extras_contact_not_empty" CHECK ("property_extras_contact"."whatsapp_number" IS NOT NULL OR "property_extras_contact"."email" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "property_extras_contact" ADD CONSTRAINT "property_extras_contact_property_id_property_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."property"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_extras_contact" ADD CONSTRAINT "property_extras_contact_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_extras_contact" ADD CONSTRAINT "property_extras_contact_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "property_extras_contact_workspace_idx" ON "property_extras_contact" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "property_extras_contact_updated_by_idx" ON "property_extras_contact" USING btree ("updated_by") WHERE "property_extras_contact"."updated_by" IS NOT NULL;--> statement-breakpoint
-- Row-level security and grants for spec 032a (data model).
--
-- * question_resolution: every member of the request's workspace reads it (Preguntas). A member
--   with a role there may record a discard; only owners and admins of an active workspace
--   (app_can_manage_assistant, 0027) may record a save, since a save edits the guide. The trace
--   must belong to the same workspace. No UPDATE or DELETE grant: a resolution never changes
--   (spec AC-SEC-005), and it goes with its trace (cascade).
-- * property_extras_contact: every member of the request's workspace reads it (the house's
--   «Ajustes» tab); owners and admins of an active workspace insert, update and delete it, as
--   workspace_contact (0044). The house must belong to the same workspace. The guest guide reads
--   it in the system context.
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
--> statement-breakpoint
ALTER TABLE property_extras_contact ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE property_extras_contact FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY property_extras_contact_system ON property_extras_contact FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY property_extras_contact_read ON property_extras_contact FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IS NOT NULL);
--> statement-breakpoint
CREATE POLICY property_extras_contact_insert ON property_extras_contact FOR INSERT TO guidesk_app
  WITH CHECK (
    workspace_id = app_current_workspace_id()
    AND app_can_manage_assistant(workspace_id)
    AND EXISTS (
      SELECT 1 FROM public.property p
       WHERE p.id = property_id AND p.workspace_id = property_extras_contact.workspace_id
    )
  );
--> statement-breakpoint
CREATE POLICY property_extras_contact_update ON property_extras_contact FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_can_manage_assistant(workspace_id))
  WITH CHECK (workspace_id = app_current_workspace_id() AND app_can_manage_assistant(workspace_id));
--> statement-breakpoint
CREATE POLICY property_extras_contact_delete ON property_extras_contact FOR DELETE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_can_manage_assistant(workspace_id));
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON property_extras_contact TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (whatsapp_number, email, updated_by, updated_at) ON property_extras_contact TO guidesk_app;
