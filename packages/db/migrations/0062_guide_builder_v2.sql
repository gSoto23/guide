ALTER TABLE "import_item" DROP CONSTRAINT "import_item_ciphertext_key";--> statement-breakpoint
ALTER TABLE "guide_section" ADD COLUMN "cover_media_id" uuid;--> statement-breakpoint
ALTER TABLE "shared_block" ADD COLUMN "all_properties" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "import_item" ADD COLUMN "wifi_password_ciphertext" "bytea";--> statement-breakpoint
ALTER TABLE "guide_section" ADD CONSTRAINT "guide_section_cover_media_id_media_object_id_fk" FOREIGN KEY ("cover_media_id") REFERENCES "public"."media_object"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "guide_section_cover_idx" ON "guide_section" USING btree ("cover_media_id") WHERE "guide_section"."cover_media_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "import_item" ADD CONSTRAINT "import_item_ciphertext_key" CHECK (("import_item"."calendar_url_ciphertext" IS NULL AND "import_item"."gate_code_ciphertext" IS NULL
        AND "import_item"."lockbox_code_ciphertext" IS NULL AND "import_item"."wifi_password_ciphertext" IS NULL)
        OR "import_item"."data_key_id" IS NOT NULL);