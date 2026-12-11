CREATE TABLE "business_statement" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"month" text NOT NULL,
	"purchases_count" integer NOT NULL,
	"sales_crc" bigint NOT NULL,
	"commission_crc" bigint NOT NULL,
	"credits_crc" bigint NOT NULL,
	"total_crc" bigint NOT NULL,
	"invoice_reference" text NOT NULL,
	"status" text NOT NULL,
	"due_on" date NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_on" date,
	"paid_method" text,
	"paid_by" text,
	"reminder_1_at" timestamp with time zone,
	"reminder_2_at" timestamp with time zone,
	"called_at" timestamp with time zone,
	"called_by" text,
	"call_note" text,
	CONSTRAINT "business_statement_month_shape" CHECK ("business_statement"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "business_statement_status_valid" CHECK ("business_statement"."status" IN ('sent', 'overdue', 'paid')),
	CONSTRAINT "business_statement_method_valid" CHECK ("business_statement"."paid_method" IS NULL OR "business_statement"."paid_method" IN ('transfer', 'sinpe_movil', 'none')),
	CONSTRAINT "business_statement_total" CHECK ("business_statement"."total_crc" = "business_statement"."commission_crc" - "business_statement"."credits_crc" AND "business_statement"."credits_crc" >= 0
        AND "business_statement"."purchases_count" >= 0 AND "business_statement"."sales_crc" >= 0),
	CONSTRAINT "business_statement_paid_shape" CHECK (("business_statement"."status" = 'paid') = ("business_statement"."paid_on" IS NOT NULL)
        AND ("business_statement"."paid_on" IS NULL) = ("business_statement"."paid_method" IS NULL)
        AND ("business_statement"."paid_method" = 'none') = ("business_statement"."total_crc" = 0)),
	CONSTRAINT "business_statement_overdue_positive" CHECK ("business_statement"."status" <> 'overdue' OR "business_statement"."total_crc" > 0),
	CONSTRAINT "business_statement_call_shape" CHECK (("business_statement"."called_at" IS NULL) = ("business_statement"."call_note" IS NULL)
        AND ("business_statement"."call_note" IS NULL OR char_length("business_statement"."call_note") BETWEEN 1 AND 300))
);
--> statement-breakpoint
CREATE TABLE "business_statement_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"statement_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"purchase_id" uuid,
	"redemption_id" uuid,
	"amount_crc" integer NOT NULL,
	"note" text,
	"made_month" text,
	CONSTRAINT "business_statement_line_kind_valid" CHECK ("business_statement_line"."kind" IN ('purchase', 'adjustment', 'credit')),
	CONSTRAINT "business_statement_line_shape" CHECK (CASE "business_statement_line"."kind"
        WHEN 'purchase' THEN "business_statement_line"."purchase_id" IS NOT NULL AND "business_statement_line"."redemption_id" IS NULL
          AND "business_statement_line"."note" IS NULL AND "business_statement_line"."made_month" IS NULL AND "business_statement_line"."amount_crc" >= 0
        WHEN 'adjustment' THEN "business_statement_line"."purchase_id" IS NOT NULL AND "business_statement_line"."redemption_id" IS NULL
          AND "business_statement_line"."note" IN ('late', 'correction') AND "business_statement_line"."made_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
        ELSE "business_statement_line"."redemption_id" IS NOT NULL AND "business_statement_line"."purchase_id" IS NULL
          AND "business_statement_line"."note" IS NULL AND "business_statement_line"."made_month" IS NULL AND "business_statement_line"."amount_crc" >= 0
      END)
);
--> statement-breakpoint
CREATE TABLE "host_earning" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid,
	"purchase_id" uuid NOT NULL,
	"property_id" uuid,
	"business_id" uuid NOT NULL,
	"amount_crc" integer NOT NULL,
	"source" text NOT NULL,
	"earned_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "host_earning_source_valid" CHECK ("host_earning"."source" IN ('purchase', 'correction')),
	CONSTRAINT "host_earning_amount" CHECK (("host_earning"."source" = 'purchase' AND "host_earning"."amount_crc" > 0) OR ("host_earning"."source" = 'correction' AND "host_earning"."amount_crc" <> 0))
);
--> statement-breakpoint
CREATE TABLE "payout" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"workspace_id" uuid,
	"amount_crc" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"details_hint" text NOT NULL,
	"paid_on" date,
	"paid_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payout_status_valid" CHECK ("payout"."status" IN ('pending', 'paid', 'released')),
	CONSTRAINT "payout_amount_positive" CHECK ("payout"."amount_crc" > 0),
	CONSTRAINT "payout_paid_shape" CHECK (("payout"."status" = 'paid') = ("payout"."paid_on" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "payout_batch" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payout_on" date NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"export_count" integer DEFAULT 0 NOT NULL,
	"last_exported_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	CONSTRAINT "payout_batch_status_valid" CHECK ("payout_batch"."status" IN ('pending', 'closed')),
	CONSTRAINT "payout_batch_closed_shape" CHECK (("payout_batch"."status" = 'closed') = ("payout_batch"."closed_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "payout_details" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"method" text NOT NULL,
	"details_ciphertext" "bytea" NOT NULL,
	"data_key_id" uuid NOT NULL,
	"hint" text NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_by" text,
	CONSTRAINT "payout_details_method_valid" CHECK ("payout_details"."method" IN ('iban', 'sinpe_movil')),
	CONSTRAINT "payout_details_hint_length" CHECK (char_length("payout_details"."hint") BETWEEN 1 AND 60)
);
--> statement-breakpoint
CREATE TABLE "payout_line" (
	"payout_id" uuid NOT NULL,
	"host_earning_id" uuid NOT NULL,
	"amount_crc" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "business_statement" ADD CONSTRAINT "business_statement_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_statement" ADD CONSTRAINT "business_statement_paid_by_user_id_fk" FOREIGN KEY ("paid_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_statement" ADD CONSTRAINT "business_statement_called_by_user_id_fk" FOREIGN KEY ("called_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_statement_line" ADD CONSTRAINT "business_statement_line_statement_id_business_statement_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."business_statement"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_statement_line" ADD CONSTRAINT "business_statement_line_purchase_id_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchase"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_statement_line" ADD CONSTRAINT "business_statement_line_redemption_id_redemption_id_fk" FOREIGN KEY ("redemption_id") REFERENCES "public"."redemption"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_earning" ADD CONSTRAINT "host_earning_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_earning" ADD CONSTRAINT "host_earning_purchase_id_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchase"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_earning" ADD CONSTRAINT "host_earning_property_id_property_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."property"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_earning" ADD CONSTRAINT "host_earning_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout" ADD CONSTRAINT "payout_batch_id_payout_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."payout_batch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout" ADD CONSTRAINT "payout_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout" ADD CONSTRAINT "payout_paid_by_user_id_fk" FOREIGN KEY ("paid_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_batch" ADD CONSTRAINT "payout_batch_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_details" ADD CONSTRAINT "payout_details_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_details" ADD CONSTRAINT "payout_details_data_key_id_workspace_data_key_id_fk" FOREIGN KEY ("data_key_id") REFERENCES "public"."workspace_data_key"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_details" ADD CONSTRAINT "payout_details_changed_by_user_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_line" ADD CONSTRAINT "payout_line_payout_id_payout_id_fk" FOREIGN KEY ("payout_id") REFERENCES "public"."payout"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_line" ADD CONSTRAINT "payout_line_host_earning_id_host_earning_id_fk" FOREIGN KEY ("host_earning_id") REFERENCES "public"."host_earning"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "business_statement_month_uq" ON "business_statement" USING btree ("business_id","month");--> statement-breakpoint
CREATE INDEX "business_statement_month_status_idx" ON "business_statement" USING btree ("month","status");--> statement-breakpoint
CREATE UNIQUE INDEX "business_statement_line_redemption_uq" ON "business_statement_line" USING btree ("redemption_id");--> statement-breakpoint
CREATE UNIQUE INDEX "business_statement_line_purchase_uq" ON "business_statement_line" USING btree ("statement_id","purchase_id");--> statement-breakpoint
CREATE INDEX "business_statement_line_purchase_idx" ON "business_statement_line" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "business_statement_line_statement_idx" ON "business_statement_line" USING btree ("statement_id");--> statement-breakpoint
CREATE UNIQUE INDEX "host_earning_purchase_uq" ON "host_earning" USING btree ("purchase_id") WHERE "host_earning"."source" = 'purchase';--> statement-breakpoint
CREATE INDEX "host_earning_workspace_idx" ON "host_earning" USING btree ("workspace_id","earned_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "host_earning_purchase_idx" ON "host_earning" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "payout_batch_idx" ON "payout" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "payout_workspace_idx" ON "payout" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payout_batch_pending_uq" ON "payout_batch" USING btree ("status") WHERE "payout_batch"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "payout_line_earning_uq" ON "payout_line" USING btree ("host_earning_id");--> statement-breakpoint
CREATE INDEX "payout_line_payout_idx" ON "payout_line" USING btree ("payout_id");