CREATE TABLE "audit_warning" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule" text NOT NULL,
	"business_id" uuid NOT NULL,
	"business_access_id" uuid,
	"benefit_code_id" uuid,
	"purchase_id" uuid,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_warning_rule_valid" CHECK ("audit_warning"."rule" IN ('access_locked', 'business_paused', 'points_shortfall', 'device_time_odd')),
	CONSTRAINT "audit_warning_status_valid" CHECK ("audit_warning"."status" IN ('open', 'reviewed')),
	CONSTRAINT "audit_warning_detail_size" CHECK (octet_length("audit_warning"."detail"::text) <= 2000),
	CONSTRAINT "audit_warning_note_length" CHECK ("audit_warning"."note" IS NULL OR char_length("audit_warning"."note") BETWEEN 1 AND 500)
);
--> statement-breakpoint
CREATE TABLE "code_validation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"business_access_id" uuid NOT NULL,
	"benefit_code_id" uuid,
	"workspace_id" uuid,
	"code" text,
	"typed_code" text,
	"result" text NOT NULL,
	"offer_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "code_validation_result_valid" CHECK ("code_validation"."result" IN ('valid', 'expired', 'not_yet_valid', 'other_country', 'revoked', 'unknown')),
	CONSTRAINT "code_validation_unknown_shape" CHECK ((("code_validation"."result" = 'unknown') = ("code_validation"."typed_code" IS NOT NULL))
        AND (("code_validation"."result" = 'unknown') = ("code_validation"."code" IS NULL))
        AND ("code_validation"."result" <> 'unknown' OR "code_validation"."benefit_code_id" IS NULL)),
	CONSTRAINT "code_validation_code_valid" CHECK ("code_validation"."code" IS NULL OR "code_validation"."code" ~ '^[A-Z]{2,3}-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$'),
	CONSTRAINT "code_validation_typed_length" CHECK ("code_validation"."typed_code" IS NULL OR char_length("code_validation"."typed_code") <= 32),
	CONSTRAINT "code_validation_offer_when_valid" CHECK ("code_validation"."offer_id" IS NULL OR "code_validation"."result" = 'valid')
);
--> statement-breakpoint
CREATE TABLE "invoice_photo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"validation_id" uuid NOT NULL,
	"business_access_id" uuid NOT NULL,
	"status" text DEFAULT 'uploading' NOT NULL,
	"declared_type" text NOT NULL,
	"declared_size" integer NOT NULL,
	"upload_key" text NOT NULL,
	"object_key" text,
	"reject_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_photo_status_valid" CHECK ("invoice_photo"."status" IN ('uploading', 'processing', 'ready', 'rejected')),
	CONSTRAINT "invoice_photo_type_valid" CHECK ("invoice_photo"."declared_type" IN ('image/jpeg', 'image/webp')),
	CONSTRAINT "invoice_photo_size_range" CHECK ("invoice_photo"."declared_size" BETWEEN 1 AND 1048576),
	CONSTRAINT "invoice_photo_ready_object" CHECK (("invoice_photo"."status" = 'ready') = ("invoice_photo"."object_key" IS NOT NULL)),
	CONSTRAINT "invoice_photo_reject_reason" CHECK (("invoice_photo"."status" = 'rejected') = ("invoice_photo"."reject_reason" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "purchase" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"validation_id" uuid NOT NULL,
	"send_id" uuid NOT NULL,
	"benefit_code_id" uuid,
	"workspace_id" uuid,
	"code" text NOT NULL,
	"offer_id" uuid NOT NULL,
	"guest_discount_bp" integer NOT NULL,
	"guidesk_commission_bp" integer NOT NULL,
	"host_commission_bp" integer NOT NULL,
	"total_crc" integer NOT NULL,
	"guidesk_commission_crc" integer GENERATED ALWAYS AS ((("purchase"."total_crc"::bigint * "purchase"."guidesk_commission_bp" + 5000) / 10000)::integer) STORED NOT NULL,
	"host_commission_crc" integer GENERATED ALWAYS AS ((("purchase"."total_crc"::bigint * "purchase"."host_commission_bp" + 5000) / 10000)::integer) STORED NOT NULL,
	"invoice_photo_id" uuid NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"accuracy_m" integer,
	"device_time" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"registered_by" uuid NOT NULL,
	"corrected_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"location_purged_at" timestamp with time zone,
	CONSTRAINT "purchase_total_range" CHECK ("purchase"."total_crc" BETWEEN 1 AND 5000000),
	CONSTRAINT "purchase_rates_range" CHECK ("purchase"."guest_discount_bp" BETWEEN 0 AND 10000 AND "purchase"."guidesk_commission_bp" BETWEEN 0 AND 10000 AND "purchase"."host_commission_bp" BETWEEN 0 AND 10000),
	CONSTRAINT "purchase_code_valid" CHECK ("purchase"."code" ~ '^[A-Z]{2,3}-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$'),
	CONSTRAINT "purchase_location_shape" CHECK (("purchase"."latitude" IS NULL) = ("purchase"."longitude" IS NULL)
        AND ("purchase"."latitude" IS NULL) = ("purchase"."accuracy_m" IS NULL)
        AND ("purchase"."latitude" IS NULL) = ("purchase"."location_purged_at" IS NOT NULL)),
	CONSTRAINT "purchase_location_range" CHECK ("purchase"."latitude" IS NULL OR ("purchase"."latitude" BETWEEN -90 AND 90
        AND "purchase"."longitude" BETWEEN -180 AND 180 AND "purchase"."accuracy_m" BETWEEN 0 AND 100000))
);
--> statement-breakpoint
CREATE TABLE "redemption" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"validation_id" uuid NOT NULL,
	"benefit_code_id" uuid,
	"workspace_id" uuid,
	"code" text NOT NULL,
	"business_access_id" uuid NOT NULL,
	"points" integer NOT NULL,
	"cost_crc" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "redemption_validation_uq" UNIQUE("validation_id"),
	CONSTRAINT "redemption_code_valid" CHECK ("redemption"."code" ~ '^[A-Z]{2,3}-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$'),
	CONSTRAINT "redemption_points_range" CHECK ("redemption"."points" BETWEEN 1 AND 1000000),
	CONSTRAINT "redemption_cost_range" CHECK ("redemption"."cost_crc" BETWEEN 0 AND 50000000)
);
--> statement-breakpoint
CREATE TABLE "redemption_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"redemption_id" uuid NOT NULL,
	"souvenir_id" uuid NOT NULL,
	"name" text NOT NULL,
	"points" integer NOT NULL,
	"cost_crc" integer NOT NULL,
	CONSTRAINT "redemption_item_souvenir_uq" UNIQUE("redemption_id","souvenir_id"),
	CONSTRAINT "redemption_item_name_length" CHECK (char_length("redemption_item"."name") BETWEEN 1 AND 80),
	CONSTRAINT "redemption_item_points_range" CHECK ("redemption_item"."points" BETWEEN 1 AND 100000),
	CONSTRAINT "redemption_item_cost_range" CHECK ("redemption_item"."cost_crc" BETWEEN 1 AND 1000000)
);
--> statement-breakpoint
ALTER TABLE "points_entry" DROP CONSTRAINT "points_entry_source_valid";--> statement-breakpoint
ALTER TABLE "points_entry" DROP CONSTRAINT "points_entry_points_valid";--> statement-breakpoint
ALTER TABLE "business_access" DROP CONSTRAINT "business_access_status_valid";--> statement-breakpoint
ALTER TABLE "points_entry" ADD COLUMN "purchase_id" uuid;--> statement-breakpoint
ALTER TABLE "points_entry" ADD COLUMN "redemption_id" uuid;--> statement-breakpoint
ALTER TABLE "business_access" ADD COLUMN "activated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "business_access" ADD COLUMN "last_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "business_access" ADD COLUMN "welcomed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "business_access" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "audit_warning" ADD CONSTRAINT "audit_warning_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_warning" ADD CONSTRAINT "audit_warning_business_access_id_business_access_id_fk" FOREIGN KEY ("business_access_id") REFERENCES "public"."business_access"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_warning" ADD CONSTRAINT "audit_warning_benefit_code_id_benefit_code_id_fk" FOREIGN KEY ("benefit_code_id") REFERENCES "public"."benefit_code"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_warning" ADD CONSTRAINT "audit_warning_purchase_id_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchase"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_warning" ADD CONSTRAINT "audit_warning_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_validation" ADD CONSTRAINT "code_validation_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_validation" ADD CONSTRAINT "code_validation_business_access_id_business_access_id_fk" FOREIGN KEY ("business_access_id") REFERENCES "public"."business_access"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_validation" ADD CONSTRAINT "code_validation_benefit_code_id_benefit_code_id_fk" FOREIGN KEY ("benefit_code_id") REFERENCES "public"."benefit_code"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_validation" ADD CONSTRAINT "code_validation_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_validation" ADD CONSTRAINT "code_validation_offer_id_business_offer_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."business_offer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_photo" ADD CONSTRAINT "invoice_photo_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_photo" ADD CONSTRAINT "invoice_photo_validation_id_code_validation_id_fk" FOREIGN KEY ("validation_id") REFERENCES "public"."code_validation"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_photo" ADD CONSTRAINT "invoice_photo_business_access_id_business_access_id_fk" FOREIGN KEY ("business_access_id") REFERENCES "public"."business_access"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_validation_id_code_validation_id_fk" FOREIGN KEY ("validation_id") REFERENCES "public"."code_validation"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_benefit_code_id_benefit_code_id_fk" FOREIGN KEY ("benefit_code_id") REFERENCES "public"."benefit_code"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_offer_id_business_offer_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."business_offer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_invoice_photo_id_invoice_photo_id_fk" FOREIGN KEY ("invoice_photo_id") REFERENCES "public"."invoice_photo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_registered_by_business_access_id_fk" FOREIGN KEY ("registered_by") REFERENCES "public"."business_access"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption" ADD CONSTRAINT "redemption_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption" ADD CONSTRAINT "redemption_validation_id_code_validation_id_fk" FOREIGN KEY ("validation_id") REFERENCES "public"."code_validation"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption" ADD CONSTRAINT "redemption_benefit_code_id_benefit_code_id_fk" FOREIGN KEY ("benefit_code_id") REFERENCES "public"."benefit_code"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption" ADD CONSTRAINT "redemption_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption" ADD CONSTRAINT "redemption_business_access_id_business_access_id_fk" FOREIGN KEY ("business_access_id") REFERENCES "public"."business_access"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption_item" ADD CONSTRAINT "redemption_item_redemption_id_redemption_id_fk" FOREIGN KEY ("redemption_id") REFERENCES "public"."redemption"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption_item" ADD CONSTRAINT "redemption_item_souvenir_id_souvenir_id_fk" FOREIGN KEY ("souvenir_id") REFERENCES "public"."souvenir"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_warning_status_idx" ON "audit_warning" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "audit_warning_business_idx" ON "audit_warning" USING btree ("business_id","rule","created_at");--> statement-breakpoint
CREATE INDEX "audit_warning_access_idx" ON "audit_warning" USING btree ("business_access_id") WHERE "audit_warning"."business_access_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "audit_warning_code_idx" ON "audit_warning" USING btree ("benefit_code_id") WHERE "audit_warning"."benefit_code_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "audit_warning_purchase_idx" ON "audit_warning" USING btree ("purchase_id") WHERE "audit_warning"."purchase_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "audit_warning_reviewed_by_idx" ON "audit_warning" USING btree ("reviewed_by") WHERE "audit_warning"."reviewed_by" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "code_validation_business_idx" ON "code_validation" USING btree ("business_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "code_validation_unknown_idx" ON "code_validation" USING btree ("business_access_id","created_at") WHERE "code_validation"."result" = 'unknown';--> statement-breakpoint
CREATE INDEX "code_validation_code_idx" ON "code_validation" USING btree ("benefit_code_id","created_at");--> statement-breakpoint
CREATE INDEX "code_validation_workspace_idx" ON "code_validation" USING btree ("workspace_id") WHERE "code_validation"."workspace_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "code_validation_offer_idx" ON "code_validation" USING btree ("offer_id") WHERE "code_validation"."offer_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "invoice_photo_validation_idx" ON "invoice_photo" USING btree ("validation_id");--> statement-breakpoint
CREATE INDEX "invoice_photo_business_idx" ON "invoice_photo" USING btree ("business_id","created_at");--> statement-breakpoint
CREATE INDEX "invoice_photo_access_idx" ON "invoice_photo" USING btree ("business_access_id");--> statement-breakpoint
CREATE INDEX "invoice_photo_uploading_idx" ON "invoice_photo" USING btree ("status","created_at") WHERE "invoice_photo"."status" = 'uploading';--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_live_validation_uq" ON "purchase" USING btree ("validation_id") WHERE "purchase"."cancelled_at" IS NULL;--> statement-breakpoint
CREATE INDEX "purchase_validation_idx" ON "purchase" USING btree ("validation_id");--> statement-breakpoint
CREATE INDEX "purchase_business_device_idx" ON "purchase" USING btree ("business_id","device_time" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "purchase_code_idx" ON "purchase" USING btree ("benefit_code_id") WHERE "purchase"."benefit_code_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "purchase_workspace_idx" ON "purchase" USING btree ("workspace_id") WHERE "purchase"."workspace_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "purchase_offer_idx" ON "purchase" USING btree ("offer_id");--> statement-breakpoint
CREATE INDEX "purchase_registered_by_idx" ON "purchase" USING btree ("registered_by");--> statement-breakpoint
CREATE INDEX "purchase_invoice_photo_idx" ON "purchase" USING btree ("invoice_photo_id");--> statement-breakpoint
CREATE INDEX "purchase_location_retention_idx" ON "purchase" USING btree ("received_at") WHERE "purchase"."location_purged_at" IS NULL;--> statement-breakpoint
CREATE INDEX "redemption_business_idx" ON "redemption" USING btree ("business_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "redemption_code_idx" ON "redemption" USING btree ("benefit_code_id") WHERE "redemption"."benefit_code_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "redemption_workspace_idx" ON "redemption" USING btree ("workspace_id") WHERE "redemption"."workspace_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "redemption_access_idx" ON "redemption" USING btree ("business_access_id");--> statement-breakpoint
CREATE INDEX "redemption_item_souvenir_idx" ON "redemption_item" USING btree ("souvenir_id");--> statement-breakpoint
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_purchase_id_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchase"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_redemption_id_redemption_id_fk" FOREIGN KEY ("redemption_id") REFERENCES "public"."redemption"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "points_entry_purchase_idx" ON "points_entry" USING btree ("purchase_id") WHERE "points_entry"."purchase_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "points_entry_redemption_idx" ON "points_entry" USING btree ("redemption_id") WHERE "points_entry"."redemption_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_source_link" CHECK (("points_entry"."source" = 'purchase' AND "points_entry"."points" > 0 AND "points_entry"."redemption_id" IS NULL)
        OR ("points_entry"."source" = 'correction' AND "points_entry"."purchase_id" IS NOT NULL AND "points_entry"."redemption_id" IS NULL)
        OR ("points_entry"."source" = 'redemption' AND "points_entry"."points" < 0 AND "points_entry"."purchase_id" IS NULL));--> statement-breakpoint
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_source_valid" CHECK ("points_entry"."source" IN ('purchase', 'redemption', 'correction'));--> statement-breakpoint
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_points_valid" CHECK ("points_entry"."points" <> 0 AND "points_entry"."points" BETWEEN -1000000 AND 1000000);--> statement-breakpoint
ALTER TABLE "business_access" ADD CONSTRAINT "business_access_removed_at" CHECK (("business_access"."status" = 'removed') = ("business_access"."removed_at" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "business_access" ADD CONSTRAINT "business_access_activated_at" CHECK ("business_access"."status" <> 'active' OR "business_access"."activated_at" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "business_access" ADD CONSTRAINT "business_access_status_valid" CHECK ("business_access"."status" IN ('pending', 'active', 'removed'));
--> statement-breakpoint
ALTER TABLE "points_entry" DROP COLUMN "source_id";
