CREATE TABLE "workspace_contact" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"whatsapp_number" text,
	"whatsapp_enabled" boolean DEFAULT false NOT NULL,
	"email" text,
	"email_enabled" boolean DEFAULT false NOT NULL,
	"urgent_phone" text,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_contact_workspace_uq" UNIQUE("workspace_id"),
	CONSTRAINT "workspace_contact_whatsapp_valid" CHECK ("workspace_contact"."whatsapp_number" IS NULL OR "workspace_contact"."whatsapp_number" ~ '^[0-9]{8,15}$'),
	CONSTRAINT "workspace_contact_whatsapp_enabled" CHECK (NOT "workspace_contact"."whatsapp_enabled" OR "workspace_contact"."whatsapp_number" IS NOT NULL),
	CONSTRAINT "workspace_contact_email_valid" CHECK ("workspace_contact"."email" IS NULL OR (char_length("workspace_contact"."email") <= 254 AND position('@' in "workspace_contact"."email") > 1)),
	CONSTRAINT "workspace_contact_email_enabled" CHECK (NOT "workspace_contact"."email_enabled" OR "workspace_contact"."email" IS NOT NULL),
	CONSTRAINT "workspace_contact_urgent_phone_valid" CHECK ("workspace_contact"."urgent_phone" IS NULL OR "workspace_contact"."urgent_phone" ~ '^[0-9]{8,15}$')
);
--> statement-breakpoint
ALTER TABLE "guide_item" DROP CONSTRAINT "guide_item_kind_valid";--> statement-breakpoint
ALTER TABLE "guide_item" DROP CONSTRAINT "guide_item_media";--> statement-breakpoint
ALTER TABLE "media_object" DROP CONSTRAINT "media_object_kind_valid";--> statement-breakpoint
ALTER TABLE "import_item" DROP CONSTRAINT "import_item_calendar_key";--> statement-breakpoint
ALTER TABLE "service_request" ADD COLUMN "channel" text;--> statement-breakpoint
ALTER TABLE "import_item" ADD COLUMN "gate_code_ciphertext" "bytea";--> statement-breakpoint
ALTER TABLE "import_item" ADD COLUMN "lockbox_code_ciphertext" "bytea";--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "access_method" text;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "check_in_note" text;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "wifi_network" text;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "district_code" char(5);--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "latitude" double precision;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "longitude" double precision;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "health_center_name" text;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "health_center_phone" text;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "health_center_hours" text;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "health_center_latitude" double precision;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "health_center_longitude" double precision;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "gate_code_field_id" uuid;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "lockbox_code_field_id" uuid;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "wifi_password_field_id" uuid;--> statement-breakpoint
ALTER TABLE "workspace_contact" ADD CONSTRAINT "workspace_contact_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_contact" ADD CONSTRAINT "workspace_contact_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_gate_code_field_id_restricted_value_id_fk" FOREIGN KEY ("gate_code_field_id") REFERENCES "public"."restricted_value"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_lockbox_code_field_id_restricted_value_id_fk" FOREIGN KEY ("lockbox_code_field_id") REFERENCES "public"."restricted_value"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_wifi_password_field_id_restricted_value_id_fk" FOREIGN KEY ("wifi_password_field_id") REFERENCES "public"."restricted_value"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_request" ADD CONSTRAINT "service_request_channel_valid" CHECK ("service_request"."channel" IS NULL OR "service_request"."channel" IN ('whatsapp', 'email'));--> statement-breakpoint
ALTER TABLE "guide_item" ADD CONSTRAINT "guide_item_kind_valid" CHECK ("guide_item"."kind" IN ('text', 'image', 'video', 'recommendation', 'fact', 'step', 'document'));--> statement-breakpoint
ALTER TABLE "guide_item" ADD CONSTRAINT "guide_item_media" CHECK (("guide_item"."kind" IN ('image', 'video', 'document') AND "guide_item"."media_id" IS NOT NULL)
        OR "guide_item"."kind" = 'step'
        OR ("guide_item"."kind" NOT IN ('image', 'video', 'document', 'step') AND "guide_item"."media_id" IS NULL));--> statement-breakpoint
ALTER TABLE "media_object" ADD CONSTRAINT "media_object_kind_valid" CHECK ("media_object"."kind" IN ('image', 'video', 'document'));--> statement-breakpoint
ALTER TABLE "import_item" ADD CONSTRAINT "import_item_ciphertext_key" CHECK (("import_item"."calendar_url_ciphertext" IS NULL AND "import_item"."gate_code_ciphertext" IS NULL
        AND "import_item"."lockbox_code_ciphertext" IS NULL) OR "import_item"."data_key_id" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_access_method_valid" CHECK ("property"."access_method" IN ('keybox', 'gate', 'gate_keybox', 'in_person', 'reception'));--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_check_in_note_length" CHECK ("property"."check_in_note" IS NULL OR char_length("property"."check_in_note") BETWEEN 1 AND 200);--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_wifi_network_length" CHECK ("property"."wifi_network" IS NULL OR char_length("property"."wifi_network") BETWEEN 1 AND 64);--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_district_code_valid" CHECK ("property"."district_code" IS NULL
        OR ("property"."district_code" ~ '^[0-9]{5}$' AND coalesce("property"."country", '') = 'CR'));--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_pin_valid" CHECK (("property"."latitude" IS NULL) = ("property"."longitude" IS NULL)
        AND coalesce("property"."latitude" BETWEEN -90 AND 90 AND "property"."longitude" BETWEEN -180 AND 180, true));--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_health_center_valid" CHECK (("property"."health_center_name" IS NULL OR char_length("property"."health_center_name") BETWEEN 1 AND 80)
        AND ("property"."health_center_phone" IS NULL OR "property"."health_center_phone" ~ '^[0-9]{8,15}$')
        AND ("property"."health_center_hours" IS NULL OR char_length("property"."health_center_hours") BETWEEN 1 AND 80)
        AND ("property"."health_center_name" IS NOT NULL OR ("property"."health_center_phone" IS NULL
          AND "property"."health_center_hours" IS NULL AND "property"."health_center_latitude" IS NULL)));--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_health_center_pin_valid" CHECK (("property"."health_center_latitude" IS NULL) = ("property"."health_center_longitude" IS NULL)
        AND coalesce("property"."health_center_latitude" BETWEEN -90 AND 90
          AND "property"."health_center_longitude" BETWEEN -180 AND 180, true));