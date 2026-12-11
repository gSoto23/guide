DROP INDEX "business_statement_line_statement_idx";--> statement-breakpoint
CREATE INDEX "business_statement_paid_by_idx" ON "business_statement" USING btree ("paid_by") WHERE "business_statement"."paid_by" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "business_statement_called_by_idx" ON "business_statement" USING btree ("called_by") WHERE "business_statement"."called_by" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "business_statement_line_purchase_once_uq" ON "business_statement_line" USING btree ("purchase_id") WHERE "business_statement_line"."kind" = 'purchase';--> statement-breakpoint
CREATE INDEX "host_earning_property_idx" ON "host_earning" USING btree ("property_id") WHERE "host_earning"."property_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "host_earning_business_idx" ON "host_earning" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "payout_paid_by_idx" ON "payout" USING btree ("paid_by") WHERE "payout"."paid_by" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "payout_batch_created_by_idx" ON "payout_batch" USING btree ("created_by") WHERE "payout_batch"."created_by" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "payout_details_data_key_idx" ON "payout_details" USING btree ("data_key_id");--> statement-breakpoint
CREATE INDEX "payout_details_changed_by_idx" ON "payout_details" USING btree ("changed_by") WHERE "payout_details"."changed_by" IS NOT NULL;