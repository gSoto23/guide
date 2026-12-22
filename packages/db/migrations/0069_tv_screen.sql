CREATE TABLE "tv_screen" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"token_ciphertext" "bytea" NOT NULL,
	"data_key_id" uuid NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"pairing_open_until" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"replaced_at" timestamp with time zone,
	"replaced_by" text,
	CONSTRAINT "tv_screen_token_hash_format" CHECK ("tv_screen"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "tv_screen_status_valid" CHECK ("tv_screen"."status" IN ('active', 'replaced')),
	CONSTRAINT "tv_screen_replaced_consistent" CHECK (("tv_screen"."status" = 'replaced') = ("tv_screen"."replaced_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "tv_screen_device" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"tv_screen_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"cookie_hash" text NOT NULL,
	"paired_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	"removed_by" text,
	CONSTRAINT "tv_screen_device_cookie_hash_format" CHECK ("tv_screen_device"."cookie_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "tv_screen_device_kind_valid" CHECK ("tv_screen_device"."kind" IN ('page', 'image'))
);
--> statement-breakpoint
ALTER TABLE "tv_screen" ADD CONSTRAINT "tv_screen_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tv_screen" ADD CONSTRAINT "tv_screen_property_id_property_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."property"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tv_screen" ADD CONSTRAINT "tv_screen_data_key_id_workspace_data_key_id_fk" FOREIGN KEY ("data_key_id") REFERENCES "public"."workspace_data_key"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tv_screen" ADD CONSTRAINT "tv_screen_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tv_screen" ADD CONSTRAINT "tv_screen_replaced_by_user_id_fk" FOREIGN KEY ("replaced_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tv_screen_device" ADD CONSTRAINT "tv_screen_device_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tv_screen_device" ADD CONSTRAINT "tv_screen_device_property_id_property_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."property"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tv_screen_device" ADD CONSTRAINT "tv_screen_device_tv_screen_id_tv_screen_id_fk" FOREIGN KEY ("tv_screen_id") REFERENCES "public"."tv_screen"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tv_screen_device" ADD CONSTRAINT "tv_screen_device_removed_by_user_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tv_screen_token_hash_uq" ON "tv_screen" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "tv_screen_active_uq" ON "tv_screen" USING btree ("property_id") WHERE "tv_screen"."status" = 'active';--> statement-breakpoint
CREATE INDEX "tv_screen_workspace_idx" ON "tv_screen" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tv_screen_device_cookie_hash_uq" ON "tv_screen_device" USING btree ("cookie_hash");--> statement-breakpoint
CREATE INDEX "tv_screen_device_screen_idx" ON "tv_screen_device" USING btree ("tv_screen_id");--> statement-breakpoint
CREATE INDEX "tv_screen_device_workspace_idx" ON "tv_screen_device" USING btree ("workspace_id");--> statement-breakpoint
-- Spec 040 Part I (design D3): the house's TV link and the screens paired with it. Same two contexts
-- as the stay links (migration 0022): owners and admins read them and end them in the request
-- context; creating a link (which writes the ciphertext), pairing and the guest's views run in the
-- system context. The link's ciphertext and the cookies' hashes are never selectable by guidesk_app.
ALTER TABLE tv_screen ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tv_screen FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tv_screen_device ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tv_screen_device FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tv_screen_system ON tv_screen FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY tv_screen_device_system ON tv_screen_device FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY tv_screen_read ON tv_screen FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IN ('owner', 'admin'));
--> statement-breakpoint
CREATE POLICY tv_screen_update ON tv_screen FOR UPDATE TO guidesk_app
  USING (app_can_write_guides(workspace_id))
  WITH CHECK (app_can_write_guides(workspace_id));
--> statement-breakpoint
GRANT SELECT (
  id, workspace_id, property_id, status, pairing_open_until, created_by, created_at, replaced_at,
  replaced_by
) ON tv_screen TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (status, pairing_open_until, replaced_at, replaced_by) ON tv_screen TO guidesk_app;
--> statement-breakpoint
CREATE POLICY tv_screen_device_read ON tv_screen_device FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IN ('owner', 'admin'));
--> statement-breakpoint
CREATE POLICY tv_screen_device_update ON tv_screen_device FOR UPDATE TO guidesk_app
  USING (app_can_write_guides(workspace_id))
  WITH CHECK (app_can_write_guides(workspace_id));
--> statement-breakpoint
GRANT SELECT (
  id, workspace_id, property_id, tv_screen_id, kind, paired_at, last_seen_at, removed_at, removed_by
) ON tv_screen_device TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (removed_at, removed_by) ON tv_screen_device TO guidesk_app;
--> statement-breakpoint
-- A TV link belongs to its property's workspace; a paired screen to its link's workspace and house.
CREATE OR REPLACE FUNCTION tv_screen_matches_property() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NOT EXISTS (
      SELECT 1 FROM public.property p
      WHERE p.id = NEW.property_id AND p.workspace_id = NEW.workspace_id
    ) THEN
      RAISE EXCEPTION 'tv_screen does not match its property' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
CREATE TRIGGER tv_screen_matches_property
  BEFORE INSERT OR UPDATE OF workspace_id, property_id ON tv_screen
  FOR EACH ROW EXECUTE FUNCTION tv_screen_matches_property();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION tv_screen_device_matches_screen() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NOT EXISTS (
      SELECT 1 FROM public.tv_screen s
      WHERE s.id = NEW.tv_screen_id AND s.workspace_id = NEW.workspace_id AND s.property_id = NEW.property_id
    ) THEN
      RAISE EXCEPTION 'tv_screen_device does not match its screen' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
CREATE TRIGGER tv_screen_device_matches_screen
  BEFORE INSERT OR UPDATE OF tv_screen_id, workspace_id, property_id ON tv_screen_device
  FOR EACH ROW EXECUTE FUNCTION tv_screen_device_matches_screen();
