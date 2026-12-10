CREATE TABLE "booking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"code_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"local_time" time,
	"party_size" smallint,
	"note" text,
	"language" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"moved_by" text DEFAULT 'system' NOT NULL,
	"reason" text,
	"proposed_date" date,
	"proposed_time" time,
	"answer_by" timestamp with time zone NOT NULL,
	"over_at" timestamp with time zone NOT NULL,
	"answered_at" timestamp with time zone,
	"answered_by_access_id" uuid,
	"purchase_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_status_valid" CHECK ("booking"."status" IN ('pending', 'confirmed', 'proposed', 'declined', 'unconfirmed', 'cancelled', 'came', 'no_show')),
	CONSTRAINT "booking_moved_by_valid" CHECK ("booking"."moved_by" IN ('guest', 'access', 'system')),
	CONSTRAINT "booking_language_valid" CHECK ("booking"."language" IN ('es', 'en')),
	CONSTRAINT "booking_party_range" CHECK ("booking"."party_size" IS NULL OR "booking"."party_size" BETWEEN 1 AND 20),
	CONSTRAINT "booking_note_length" CHECK ("booking"."note" IS NULL OR char_length("booking"."note") BETWEEN 1 AND 300),
	CONSTRAINT "booking_reason_matches" CHECK (CASE "booking"."status"
        WHEN 'declined' THEN "booking"."reason" IS NOT NULL AND "booking"."reason" IN ('no_space')
        WHEN 'cancelled' THEN "booking"."reason" IS NOT NULL AND "booking"."reason" IN ('guest', 'stay_changed', 'business_out')
        ELSE "booking"."reason" IS NULL END),
	CONSTRAINT "booking_proposal_matches" CHECK (("booking"."status" = 'proposed') = ("booking"."proposed_date" IS NOT NULL)
        AND ("booking"."proposed_date" IS NOT NULL OR "booking"."proposed_time" IS NULL)),
	CONSTRAINT "booking_answer_pair" CHECK (("booking"."answered_at" IS NULL) = ("booking"."answered_by_access_id" IS NULL)),
	CONSTRAINT "booking_came_has_purchase" CHECK (("booking"."status" = 'came') = ("booking"."purchase_id" IS NOT NULL)),
	CONSTRAINT "booking_over_after_answer" CHECK ("booking"."over_at" >= "booking"."answer_by")
);
--> statement-breakpoint
CREATE TABLE "booking_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"actor" text NOT NULL,
	"access_id" uuid,
	"reason" text,
	"proposed_date" date,
	"proposed_time" time,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_event_actor_valid" CHECK ("booking_event"."actor" IN ('guest', 'access', 'system')),
	CONSTRAINT "booking_event_access_matches" CHECK (("booking_event"."actor" = 'access') = ("booking_event"."access_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "code_validation" ADD COLUMN "booking_id" uuid;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_code_id_benefit_code_id_fk" FOREIGN KEY ("code_id") REFERENCES "public"."benefit_code"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_answered_by_access_id_business_access_id_fk" FOREIGN KEY ("answered_by_access_id") REFERENCES "public"."business_access"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_purchase_id_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchase"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_event" ADD CONSTRAINT "booking_event_booking_id_booking_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."booking"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_event" ADD CONSTRAINT "booking_event_access_id_business_access_id_fk" FOREIGN KEY ("access_id") REFERENCES "public"."business_access"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "booking_business_status_idx" ON "booking" USING btree ("business_id","status","answer_by");--> statement-breakpoint
CREATE INDEX "booking_open_idx" ON "booking" USING btree ("answer_by") WHERE "booking"."status" IN ('pending', 'proposed');--> statement-breakpoint
CREATE INDEX "booking_code_idx" ON "booking" USING btree ("code_id","created_at");--> statement-breakpoint
CREATE INDEX "booking_date_idx" ON "booking" USING btree ("local_date");--> statement-breakpoint
CREATE INDEX "booking_answered_by_idx" ON "booking" USING btree ("answered_by_access_id") WHERE "booking"."answered_by_access_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "booking_purchase_uq" ON "booking" USING btree ("purchase_id") WHERE "booking"."purchase_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "booking_event_booking_idx" ON "booking_event" USING btree ("booking_id","at");--> statement-breakpoint
CREATE INDEX "booking_event_access_idx" ON "booking_event" USING btree ("access_id") WHERE "booking_event"."access_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "code_validation" ADD CONSTRAINT "code_validation_booking_id_booking_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."booking"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "code_validation_booking_idx" ON "code_validation" USING btree ("booking_id") WHERE "code_validation"."booking_id" IS NOT NULL;