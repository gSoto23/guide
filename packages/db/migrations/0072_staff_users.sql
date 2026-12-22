-- Spec 039 «Usuarios» (design D1): the master administrator, invitations to be one, and the stamp
-- that makes each identity step good for one administrator change. No data is changed or dropped.
--
-- * user.is_master: at most one (partial unique index), always staff (check). The request role has
--   no column grant on "user" beyond its display fields (0003), so it can't read or write it.
-- * staff_invitation: owner only. RLS forced, a policy for the owner alone, no grant to guidesk_app.
-- * session_assurance.staff_change_at: identity table, owner only since 0007.
CREATE TABLE "staff_invitation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_user_id" text,
	"removed_at" timestamp with time zone,
	CONSTRAINT "staff_invitation_status_valid" CHECK ("staff_invitation"."status" IN ('pending', 'accepted', 'removed')),
	CONSTRAINT "staff_invitation_email_format" CHECK ("staff_invitation"."email" = lower("staff_invitation"."email") AND char_length("staff_invitation"."email") BETWEEN 3 AND 254 AND position('@' IN "staff_invitation"."email") > 1)
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "is_master" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "session_assurance" ADD COLUMN "staff_change_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "staff_invitation" ADD CONSTRAINT "staff_invitation_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_invitation" ADD CONSTRAINT "staff_invitation_accepted_user_id_user_id_fk" FOREIGN KEY ("accepted_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "staff_invitation_one_pending" ON "staff_invitation" USING btree ("email") WHERE "staff_invitation"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "user_one_master" ON "user" USING btree ("is_master") WHERE "user"."is_master";--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_master_is_staff" CHECK (NOT "user"."is_master" OR "user"."is_staff" IS TRUE);--> statement-breakpoint
ALTER TABLE staff_invitation ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE staff_invitation FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY staff_invitation_system ON staff_invitation FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
REVOKE ALL ON staff_invitation FROM guidesk_app;
