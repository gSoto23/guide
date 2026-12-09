CREATE TABLE "benefit_code" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"stay_id" uuid NOT NULL,
	"zone_id" uuid NOT NULL,
	"code" text NOT NULL,
	"extended_until" date,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "benefit_code_format" CHECK ("benefit_code"."code" ~ '^[A-Z]{2,3}-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$')
);
--> statement-breakpoint
CREATE TABLE "missing_purchase_report" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"benefit_code_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"purchase_date" date NOT NULL,
	"approx_amount_crc" integer NOT NULL,
	"note" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "missing_purchase_report_amount_valid" CHECK ("missing_purchase_report"."approx_amount_crc" BETWEEN 1 AND 5000000),
	CONSTRAINT "missing_purchase_report_note_length" CHECK ("missing_purchase_report"."note" IS NULL OR char_length("missing_purchase_report"."note") BETWEEN 1 AND 500),
	CONSTRAINT "missing_purchase_report_status_valid" CHECK ("missing_purchase_report"."status" IN ('pending', 'reviewed'))
);
--> statement-breakpoint
CREATE TABLE "points_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"benefit_code_id" uuid NOT NULL,
	"points" integer NOT NULL,
	"source" text NOT NULL,
	"source_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "points_entry_source_valid" CHECK ("points_entry"."source" IN ('purchase', 'redemption')),
	CONSTRAINT "points_entry_points_valid" CHECK ("points_entry"."points" <> 0 AND "points_entry"."points" BETWEEN -1000000 AND 1000000
        AND (("points_entry"."source" = 'purchase') = ("points_entry"."points" > 0)))
);
--> statement-breakpoint
CREATE TABLE "zone_district" (
	"district_code" char(5) PRIMARY KEY NOT NULL,
	"zone_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "zone_district_code_valid" CHECK ("zone_district"."district_code" ~ '^[0-9]{5}$')
);
--> statement-breakpoint
ALTER TABLE "business" DROP CONSTRAINT "business_zone_id_zone_id_fk";
--> statement-breakpoint
DROP INDEX "business_zone_status_idx";--> statement-breakpoint
ALTER TABLE "zone" ADD COLUMN "code_prefix" text;--> statement-breakpoint
-- Spec 028: La Fortuna's prefix (FR-007). Spec 027 seeded only that zone; any other zone gets the
-- first two letters of its slug, which staff can change before it has distritos.
UPDATE "zone" SET "code_prefix" = CASE WHEN "slug" = 'la-fortuna' THEN 'LF' ELSE upper(left(regexp_replace("slug", '[^a-z]', '', 'g') || 'zz', 2)) END;--> statement-breakpoint
ALTER TABLE "zone" ALTER COLUMN "code_prefix" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "benefit_code" ADD CONSTRAINT "benefit_code_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "benefit_code" ADD CONSTRAINT "benefit_code_stay_id_stay_id_fk" FOREIGN KEY ("stay_id") REFERENCES "public"."stay"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "benefit_code" ADD CONSTRAINT "benefit_code_zone_id_zone_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."zone"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "missing_purchase_report" ADD CONSTRAINT "missing_purchase_report_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "missing_purchase_report" ADD CONSTRAINT "missing_purchase_report_benefit_code_id_benefit_code_id_fk" FOREIGN KEY ("benefit_code_id") REFERENCES "public"."benefit_code"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "missing_purchase_report" ADD CONSTRAINT "missing_purchase_report_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_benefit_code_id_benefit_code_id_fk" FOREIGN KEY ("benefit_code_id") REFERENCES "public"."benefit_code"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zone_district" ADD CONSTRAINT "zone_district_zone_id_zone_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."zone"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "benefit_code_code_uq" ON "benefit_code" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "benefit_code_stay_live_uq" ON "benefit_code" USING btree ("stay_id") WHERE "benefit_code"."revoked_at" IS NULL;--> statement-breakpoint
CREATE INDEX "benefit_code_workspace_idx" ON "benefit_code" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "benefit_code_zone_idx" ON "benefit_code" USING btree ("zone_id");--> statement-breakpoint
CREATE INDEX "missing_purchase_report_code_idx" ON "missing_purchase_report" USING btree ("benefit_code_id","created_at");--> statement-breakpoint
CREATE INDEX "missing_purchase_report_status_idx" ON "missing_purchase_report" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "missing_purchase_report_workspace_idx" ON "missing_purchase_report" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "missing_purchase_report_business_idx" ON "missing_purchase_report" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "points_entry_code_idx" ON "points_entry" USING btree ("benefit_code_id","created_at");--> statement-breakpoint
CREATE INDEX "points_entry_workspace_idx" ON "points_entry" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "zone_district_zone_idx" ON "zone_district" USING btree ("zone_id");--> statement-breakpoint
CREATE INDEX "property_district_idx" ON "property" USING btree ("district_code") WHERE "property"."district_code" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "business_district_status_idx" ON "business" USING btree ("district_code","status");--> statement-breakpoint
ALTER TABLE "business" DROP COLUMN "zone_id";--> statement-breakpoint
ALTER TABLE "zone" ADD CONSTRAINT "zone_code_prefix_uq" UNIQUE("code_prefix");--> statement-breakpoint
ALTER TABLE "zone" ADD CONSTRAINT "zone_code_prefix_valid" CHECK ("zone"."code_prefix" ~ '^[A-Z]{2,3}$');