CREATE TABLE "benefit_code" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"stay_id" uuid NOT NULL,
	"zone_id" uuid,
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
ALTER TABLE "business" DROP CONSTRAINT "business_zone_id_zone_id_fk";
--> statement-breakpoint
ALTER TABLE "business" ALTER COLUMN "zone_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "zone_id" uuid;--> statement-breakpoint
ALTER TABLE "business" ADD COLUMN "country" char(2) DEFAULT 'CR' NOT NULL;--> statement-breakpoint
ALTER TABLE "zone" ADD COLUMN "code_prefix" text;--> statement-breakpoint
ALTER TABLE "zone" ADD COLUMN "center_latitude" double precision;--> statement-breakpoint
ALTER TABLE "zone" ADD COLUMN "center_longitude" double precision;--> statement-breakpoint
ALTER TABLE "zone" ADD COLUMN "radius_km" double precision;--> statement-breakpoint
-- Spec 028 FR-007 (the founder, 2026-12-09): La Fortuna is 10 km around the town's central park,
-- by the church. Spec 027 seeded only this zone; any other zone stops the migration here, since
-- its circle cannot be guessed.
UPDATE "zone" SET "code_prefix" = 'LF', "center_latitude" = 10.47089, "center_longitude" = -84.64535, "radius_km" = 10
WHERE "slug" = 'la-fortuna';--> statement-breakpoint
ALTER TABLE "zone" ALTER COLUMN "code_prefix" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "zone" ALTER COLUMN "center_latitude" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "zone" ALTER COLUMN "center_longitude" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "zone" ALTER COLUMN "radius_km" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "benefit_code" ADD CONSTRAINT "benefit_code_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "benefit_code" ADD CONSTRAINT "benefit_code_stay_id_stay_id_fk" FOREIGN KEY ("stay_id") REFERENCES "public"."stay"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "benefit_code" ADD CONSTRAINT "benefit_code_zone_id_zone_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."zone"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "missing_purchase_report" ADD CONSTRAINT "missing_purchase_report_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "missing_purchase_report" ADD CONSTRAINT "missing_purchase_report_benefit_code_id_benefit_code_id_fk" FOREIGN KEY ("benefit_code_id") REFERENCES "public"."benefit_code"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "missing_purchase_report" ADD CONSTRAINT "missing_purchase_report_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_benefit_code_id_benefit_code_id_fk" FOREIGN KEY ("benefit_code_id") REFERENCES "public"."benefit_code"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "benefit_code_code_uq" ON "benefit_code" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "benefit_code_stay_live_uq" ON "benefit_code" USING btree ("stay_id") WHERE "benefit_code"."revoked_at" IS NULL;--> statement-breakpoint
CREATE INDEX "benefit_code_workspace_idx" ON "benefit_code" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "benefit_code_stay_idx" ON "benefit_code" USING btree ("stay_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "benefit_code_zone_idx" ON "benefit_code" USING btree ("zone_id") WHERE "benefit_code"."zone_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "missing_purchase_report_code_idx" ON "missing_purchase_report" USING btree ("benefit_code_id","created_at");--> statement-breakpoint
CREATE INDEX "missing_purchase_report_status_idx" ON "missing_purchase_report" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "missing_purchase_report_workspace_idx" ON "missing_purchase_report" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "missing_purchase_report_business_idx" ON "missing_purchase_report" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "points_entry_code_idx" ON "points_entry" USING btree ("benefit_code_id","created_at");--> statement-breakpoint
CREATE INDEX "points_entry_workspace_idx" ON "points_entry" USING btree ("workspace_id");--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_zone_id_zone_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."zone"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business" ADD CONSTRAINT "business_zone_id_zone_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."zone"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "property_zone_idx" ON "property" USING btree ("zone_id") WHERE "property"."zone_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "business_country_location_idx" ON "business" USING btree ("country","latitude","longitude");--> statement-breakpoint
ALTER TABLE "zone" ADD CONSTRAINT "zone_code_prefix_uq" UNIQUE("code_prefix");--> statement-breakpoint
ALTER TABLE "business" ADD CONSTRAINT "business_country_valid" CHECK ("business"."country" ~ '^[A-Z]{2}$');--> statement-breakpoint
ALTER TABLE "zone" ADD CONSTRAINT "zone_code_prefix_valid" CHECK ("zone"."code_prefix" ~ '^[A-Z]{2,3}$' AND "zone"."code_prefix" <> ALL (ARRAY['AC', 'AD', 'AE', 'AF', 'AG', 'AI', 'AL', 'AM', 'AN', 'AO', 'AQ', 'AR', 'AS', 'AT', 'AU', 'AW', 'AX', 'AZ', 'BA', 'BB', 'BD', 'BE', 'BF', 'BG', 'BH', 'BI', 'BJ', 'BL', 'BM', 'BN', 'BO', 'BQ', 'BR', 'BS', 'BT', 'BU', 'BV', 'BW', 'BY', 'BZ', 'CA', 'CC', 'CD', 'CF', 'CG', 'CH', 'CI', 'CK', 'CL', 'CM', 'CN', 'CO', 'CP', 'CQ', 'CR', 'CS', 'CU', 'CV', 'CW', 'CX', 'CY', 'CZ', 'DD', 'DE', 'DG', 'DJ', 'DK', 'DM', 'DO', 'DY', 'DZ', 'EA', 'EC', 'EE', 'EG', 'EH', 'ER', 'ES', 'ET', 'EU', 'EZ', 'FI', 'FJ', 'FK', 'FM', 'FO', 'FR', 'FX', 'GA', 'GB', 'GD', 'GE', 'GF', 'GG', 'GH', 'GI', 'GL', 'GM', 'GN', 'GP', 'GQ', 'GR', 'GS', 'GT', 'GU', 'GW', 'GY', 'HK', 'HM', 'HN', 'HR', 'HT', 'HU', 'HV', 'IC', 'ID', 'IE', 'IL', 'IM', 'IN', 'IO', 'IQ', 'IR', 'IS', 'IT', 'JE', 'JM', 'JO', 'JP', 'KE', 'KG', 'KH', 'KI', 'KM', 'KN', 'KP', 'KR', 'KW', 'KY', 'KZ', 'LA', 'LB', 'LC', 'LI', 'LK', 'LR', 'LS', 'LT', 'LU', 'LV', 'LY', 'MA', 'MC', 'MD', 'ME', 'MF', 'MG', 'MH', 'MK', 'ML', 'MM', 'MN', 'MO', 'MP', 'MQ', 'MR', 'MS', 'MT', 'MU', 'MV', 'MW', 'MX', 'MY', 'MZ', 'NA', 'NC', 'NE', 'NF', 'NG', 'NH', 'NI', 'NL', 'NO', 'NP', 'NR', 'NU', 'NZ', 'OM', 'PA', 'PE', 'PF', 'PG', 'PH', 'PK', 'PL', 'PM', 'PN', 'PR', 'PS', 'PT', 'PW', 'PY', 'QA', 'QO', 'RE', 'RH', 'RO', 'RS', 'RU', 'RW', 'SA', 'SB', 'SC', 'SD', 'SE', 'SG', 'SH', 'SI', 'SJ', 'SK', 'SL', 'SM', 'SN', 'SO', 'SR', 'SS', 'ST', 'SU', 'SV', 'SX', 'SY', 'SZ', 'TA', 'TC', 'TD', 'TF', 'TG', 'TH', 'TJ', 'TK', 'TL', 'TM', 'TN', 'TO', 'TP', 'TR', 'TT', 'TV', 'TW', 'TZ', 'UA', 'UG', 'UK', 'UM', 'UN', 'US', 'UY', 'UZ', 'VA', 'VC', 'VD', 'VE', 'VG', 'VI', 'VN', 'VU', 'WF', 'WS', 'XA', 'XB', 'XK', 'YD', 'YE', 'YT', 'YU', 'ZA', 'ZM', 'ZR', 'ZW', 'ZZ']::text[]));--> statement-breakpoint
ALTER TABLE "zone" ADD CONSTRAINT "zone_center_valid" CHECK ("zone"."center_latitude" BETWEEN -90 AND 90 AND "zone"."center_longitude" BETWEEN -180 AND 180);--> statement-breakpoint
ALTER TABLE "zone" ADD CONSTRAINT "zone_radius_valid" CHECK ("zone"."radius_km" > 0 AND "zone"."radius_km" <= 200);