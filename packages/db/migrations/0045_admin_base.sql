CREATE TABLE "admin_action" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_user_id" text,
	"action" text NOT NULL,
	"target_kind" text NOT NULL,
	"target_id" text NOT NULL,
	"business_id" uuid,
	"before" jsonb,
	"after" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_action_action_format" CHECK ("admin_action"."action" ~ '^[a-z_]+\.[a-z_]+$'),
	CONSTRAINT "admin_action_target_length" CHECK (char_length("admin_action"."target_id") BETWEEN 1 AND 64),
	CONSTRAINT "admin_action_before_size" CHECK ("admin_action"."before" IS NULL OR octet_length("admin_action"."before"::text) <= 16384),
	CONSTRAINT "admin_action_after_size" CHECK ("admin_action"."after" IS NULL OR octet_length("admin_action"."after"::text) <= 16384)
);
--> statement-breakpoint
CREATE TABLE "ai_help_usage" (
	"workspace_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"month" date NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "ai_help_usage_property_id_month_pk" PRIMARY KEY("property_id","month"),
	CONSTRAINT "ai_help_usage_used_valid" CHECK ("ai_help_usage"."used" >= 0)
);
--> statement-breakpoint
CREATE TABLE "business" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"zone_id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"contract_signed_on" date,
	"district_code" char(5),
	"address_line1" text,
	"postal_code" text,
	"latitude" double precision,
	"longitude" double precision,
	"hours" jsonb DEFAULT '{"mon":[],"tue":[],"wed":[],"thu":[],"fri":[],"sat":[],"sun":[]}'::jsonb NOT NULL,
	"instagram_url" text,
	"tiktok_url" text,
	"website_url" text,
	"booking_enabled" boolean DEFAULT false NOT NULL,
	"booking_whatsapp" text,
	"booking_asks_time" boolean DEFAULT true NOT NULL,
	"booking_asks_party" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"status_reason" text,
	"status_changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_name_length" CHECK (char_length("business"."name") BETWEEN 1 AND 80),
	CONSTRAINT "business_category_valid" CHECK ("business"."category" IN ('food', 'tours', 'souvenirs')),
	CONSTRAINT "business_status_valid" CHECK ("business"."status" IN ('active', 'warned', 'out')),
	CONSTRAINT "business_status_reason" CHECK (("business"."status" = 'active' AND "business"."status_reason" IS NULL) OR ("business"."status" <> 'active' AND char_length("business"."status_reason") BETWEEN 1 AND 300)),
	CONSTRAINT "business_district_valid" CHECK ("business"."district_code" IS NULL OR "business"."district_code" ~ '^[0-9]{5}$'),
	CONSTRAINT "business_address_line_length" CHECK ("business"."address_line1" IS NULL OR char_length("business"."address_line1") BETWEEN 1 AND 200),
	CONSTRAINT "business_postal_code_valid" CHECK ("business"."postal_code" IS NULL OR "business"."postal_code" ~ '^[0-9]{5}$'),
	CONSTRAINT "business_pin_pair" CHECK (("business"."latitude" IS NULL) = ("business"."longitude" IS NULL)),
	CONSTRAINT "business_links_https" CHECK (("business"."instagram_url" IS NULL OR ("business"."instagram_url" LIKE 'https://%' AND char_length("business"."instagram_url") <= 300))
        AND ("business"."tiktok_url" IS NULL OR ("business"."tiktok_url" LIKE 'https://%' AND char_length("business"."tiktok_url") <= 300))
        AND ("business"."website_url" IS NULL OR ("business"."website_url" LIKE 'https://%' AND char_length("business"."website_url") <= 300))),
	CONSTRAINT "business_booking_whatsapp_valid" CHECK ("business"."booking_whatsapp" IS NULL OR "business"."booking_whatsapp" ~ '^[0-9]{8,15}$'),
	CONSTRAINT "business_booking_enabled" CHECK (NOT "business"."booking_enabled" OR "business"."booking_whatsapp" IS NOT NULL),
	CONSTRAINT "business_revision_valid" CHECK ("business"."revision" >= 0)
);
--> statement-breakpoint
CREATE TABLE "business_access" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_access_email_uq" UNIQUE("business_id","email"),
	CONSTRAINT "business_access_role_valid" CHECK ("business_access"."role" IN ('owner', 'cashier')),
	CONSTRAINT "business_access_status_valid" CHECK ("business_access"."status" IN ('pending')),
	CONSTRAINT "business_access_email_valid" CHECK (char_length("business_access"."email") <= 254 AND "business_access"."email" = lower(btrim("business_access"."email")) AND position('@' in "business_access"."email") > 1)
);
--> statement-breakpoint
CREATE TABLE "business_offer" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"guest_discount_bp" integer NOT NULL,
	"guidesk_commission_bp" integer NOT NULL,
	"host_commission_bp" integer NOT NULL,
	"condition_es" text NOT NULL,
	"condition_en" text,
	"valid_from" timestamp with time zone NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_offer_start_uq" UNIQUE("business_id","valid_from"),
	CONSTRAINT "business_offer_discount_range" CHECK ("business_offer"."guest_discount_bp" BETWEEN 1 AND 10000),
	CONSTRAINT "business_offer_commissions_range" CHECK ("business_offer"."guidesk_commission_bp" >= 0 AND "business_offer"."host_commission_bp" >= 0 AND "business_offer"."guidesk_commission_bp" + "business_offer"."host_commission_bp" BETWEEN 1 AND 5000),
	CONSTRAINT "business_offer_condition_es" CHECK (char_length("business_offer"."condition_es") BETWEEN 1 AND 300),
	CONSTRAINT "business_offer_condition_en" CHECK ("business_offer"."condition_en" IS NULL OR char_length("business_offer"."condition_en") BETWEEN 1 AND 300)
);
--> statement-breakpoint
CREATE TABLE "network_image" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid,
	"position" integer,
	"status" text DEFAULT 'uploading' NOT NULL,
	"upload_key" text NOT NULL,
	"object_prefix" text NOT NULL,
	"declared_type" text NOT NULL,
	"declared_size" integer NOT NULL,
	"variants" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"width" integer,
	"height" integer,
	"reject_reason" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "network_image_status_valid" CHECK ("network_image"."status" IN ('uploading', 'processing', 'ready', 'rejected')),
	CONSTRAINT "network_image_type_valid" CHECK ("network_image"."declared_type" IN ('image/jpeg', 'image/png', 'image/webp', 'image/heic')),
	CONSTRAINT "network_image_size_valid" CHECK ("network_image"."declared_size" BETWEEN 1 AND 10485760),
	CONSTRAINT "network_image_position_valid" CHECK (("network_image"."business_id" IS NULL AND "network_image"."position" IS NULL) OR ("network_image"."business_id" IS NOT NULL AND "network_image"."position" BETWEEN 0 AND 5))
);
--> statement-breakpoint
CREATE TABLE "network_setting" (
	"id" smallint PRIMARY KEY NOT NULL,
	"ai_help_monthly_cap" integer DEFAULT 30 NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "network_setting_single_row" CHECK ("network_setting"."id" = 1),
	CONSTRAINT "network_setting_ai_help_cap" CHECK ("network_setting"."ai_help_monthly_cap" BETWEEN 1 AND 1000)
);
--> statement-breakpoint
CREATE TABLE "souvenir" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shop_id" uuid NOT NULL,
	"name" text NOT NULL,
	"points" integer NOT NULL,
	"cost_crc" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"image_id" uuid,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "souvenir_name_length" CHECK (char_length("souvenir"."name") BETWEEN 1 AND 80),
	CONSTRAINT "souvenir_points_range" CHECK ("souvenir"."points" BETWEEN 1 AND 100000),
	CONSTRAINT "souvenir_cost_range" CHECK ("souvenir"."cost_crc" BETWEEN 1 AND 1000000),
	CONSTRAINT "souvenir_revision_valid" CHECK ("souvenir"."revision" >= 0)
);
--> statement-breakpoint
CREATE TABLE "zone" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "zone_slug_uq" UNIQUE("slug"),
	CONSTRAINT "zone_slug_valid" CHECK ("zone"."slug" ~ '^[a-z0-9-]{2,40}$'),
	CONSTRAINT "zone_name_length" CHECK (char_length("zone"."name") BETWEEN 1 AND 60)
);
--> statement-breakpoint
ALTER TABLE "admin_action" ADD CONSTRAINT "admin_action_staff_user_id_user_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_help_usage" ADD CONSTRAINT "ai_help_usage_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_help_usage" ADD CONSTRAINT "ai_help_usage_property_id_property_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."property"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business" ADD CONSTRAINT "business_zone_id_zone_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."zone"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business" ADD CONSTRAINT "business_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_access" ADD CONSTRAINT "business_access_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_access" ADD CONSTRAINT "business_access_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_offer" ADD CONSTRAINT "business_offer_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_offer" ADD CONSTRAINT "business_offer_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_image" ADD CONSTRAINT "network_image_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_image" ADD CONSTRAINT "network_image_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_setting" ADD CONSTRAINT "network_setting_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "souvenir" ADD CONSTRAINT "souvenir_shop_id_business_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."business"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "souvenir" ADD CONSTRAINT "souvenir_image_id_network_image_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."network_image"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "souvenir" ADD CONSTRAINT "souvenir_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_action_business_idx" ON "admin_action" USING btree ("business_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_action_target_idx" ON "admin_action" USING btree ("target_kind","target_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_action_created_idx" ON "admin_action" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ai_help_usage_workspace_idx" ON "ai_help_usage" USING btree ("workspace_id","month");--> statement-breakpoint
CREATE INDEX "business_zone_status_idx" ON "business" USING btree ("zone_id","status");--> statement-breakpoint
CREATE INDEX "business_status_name_idx" ON "business" USING btree ("status","name");--> statement-breakpoint
CREATE INDEX "business_access_email_idx" ON "business_access" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "network_image_prefix_uq" ON "network_image" USING btree ("object_prefix");--> statement-breakpoint
CREATE UNIQUE INDEX "network_image_position_uq" ON "network_image" USING btree ("business_id","position");--> statement-breakpoint
CREATE INDEX "souvenir_shop_idx" ON "souvenir" USING btree ("shop_id","active");