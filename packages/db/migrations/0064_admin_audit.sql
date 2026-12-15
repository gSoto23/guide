CREATE TABLE "purchase_review" (
	"purchase_id" uuid PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"question" text,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_review_status_valid" CHECK ("purchase_review"."status" IN ('correct', 'clarification')),
	CONSTRAINT "purchase_review_question_length" CHECK ("purchase_review"."question" IS NULL OR char_length("purchase_review"."question") BETWEEN 1 AND 500),
	CONSTRAINT "purchase_review_question_shape" CHECK ("purchase_review"."status" <> 'clarification' OR "purchase_review"."question" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "audit_warning" DROP CONSTRAINT "audit_warning_rule_valid";--> statement-breakpoint
ALTER TABLE "missing_purchase_report" ADD COLUMN "reviewed_by" text;--> statement-breakpoint
ALTER TABLE "missing_purchase_report" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "missing_purchase_report" ADD COLUMN "review_note" text;--> statement-breakpoint
ALTER TABLE "audit_warning" ADD COLUMN "dedupe_key" text;--> statement-breakpoint
ALTER TABLE "purchase_review" ADD CONSTRAINT "purchase_review_purchase_id_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchase"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_review" ADD CONSTRAINT "purchase_review_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "purchase_review_reviewed_by_idx" ON "purchase_review" USING btree ("reviewed_by") WHERE "purchase_review"."reviewed_by" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "missing_purchase_report" ADD CONSTRAINT "missing_purchase_report_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "missing_purchase_report_reviewed_by_idx" ON "missing_purchase_report" USING btree ("reviewed_by") WHERE "missing_purchase_report"."reviewed_by" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "audit_warning_dedupe_uq" ON "audit_warning" USING btree ("dedupe_key") WHERE "audit_warning"."dedupe_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "purchase_device_idx" ON "purchase" USING btree ("device_time") WHERE "purchase"."cancelled_at" IS NULL;--> statement-breakpoint
ALTER TABLE "missing_purchase_report" ADD CONSTRAINT "missing_purchase_report_review_note_length" CHECK ("missing_purchase_report"."review_note" IS NULL OR char_length("missing_purchase_report"."review_note") BETWEEN 1 AND 500);--> statement-breakpoint
ALTER TABLE "missing_purchase_report" ADD CONSTRAINT "missing_purchase_report_review_shape" CHECK (("missing_purchase_report"."status" = 'pending') = ("missing_purchase_report"."reviewed_at" IS NULL)
        AND ("missing_purchase_report"."status" = 'pending') = ("missing_purchase_report"."review_note" IS NULL));--> statement-breakpoint
ALTER TABLE "audit_warning" ADD CONSTRAINT "audit_warning_dedupe_key_length" CHECK ("audit_warning"."dedupe_key" IS NULL OR char_length("audit_warning"."dedupe_key") BETWEEN 1 AND 200);--> statement-breakpoint
ALTER TABLE "audit_warning" ADD CONSTRAINT "audit_warning_review_shape" CHECK (("audit_warning"."status" = 'open') = ("audit_warning"."reviewed_at" IS NULL)
        AND ("audit_warning"."status" = 'open') = ("audit_warning"."note" IS NULL));--> statement-breakpoint
ALTER TABLE "audit_warning" ADD CONSTRAINT "audit_warning_rule_valid" CHECK ("audit_warning"."rule" IN ('access_locked', 'business_paused', 'points_shortfall', 'device_time_odd', 'heavy_day', 'heavy_validity', 'heavy_same_business'));--> statement-breakpoint
-- Spec 033 (FR-010 to FR-013, research R2): heavy code use. A code's sixth live purchase in one
-- Costa Rica day, its sixteenth overall, or two at one business within 10 minutes of device time
-- (either side: queued purchases arrive out of order) each raise one warning, kept to one by its
-- dedupe key. The code's row is locked first, so two purchases of one code at the same moment count
-- each other; foreign-key checks take KEY SHARE, which this lock does not block. Nothing here
-- changes the purchase, the code or its points. The numbers are @guidesk/domain's
-- HEAVY_DAY_PURCHASES, HEAVY_VALIDITY_PURCHASES and HEAVY_SAME_BUSINESS_MINUTES; a test checks they
-- agree. Businesses have no zone column: every one is in Costa Rica (DEFAULT_BUSINESS_TIME_ZONE).
CREATE OR REPLACE FUNCTION purchase_heavy_use() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_day date;
    v_count integer;
    v_gap integer;
  BEGIN
    IF NEW.benefit_code_id IS NULL OR NEW.cancelled_at IS NOT NULL THEN
      RETURN NULL;
    END IF;
    PERFORM 1 FROM public.benefit_code c WHERE c.id = NEW.benefit_code_id FOR NO KEY UPDATE;
    v_day := (NEW.device_time AT TIME ZONE 'America/Costa_Rica')::date;

    SELECT count(*) INTO v_count FROM public.purchase p
     WHERE p.benefit_code_id = NEW.benefit_code_id
       AND p.cancelled_at IS NULL
       AND p.device_time >= (v_day::timestamp AT TIME ZONE 'America/Costa_Rica')
       AND p.device_time < ((v_day + 1)::timestamp AT TIME ZONE 'America/Costa_Rica');
    IF v_count >= 6 THEN
      INSERT INTO public.audit_warning
          (rule, business_id, business_access_id, benefit_code_id, purchase_id, detail, dedupe_key)
        VALUES ('heavy_day', NEW.business_id, NEW.registered_by, NEW.benefit_code_id, NEW.id,
          jsonb_build_object('day', v_day, 'purchases', v_count),
          'heavy_day:' || NEW.benefit_code_id || ':' || v_day)
        ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
    END IF;

    SELECT count(*) INTO v_count FROM public.purchase p
     WHERE p.benefit_code_id = NEW.benefit_code_id AND p.cancelled_at IS NULL;
    IF v_count >= 16 THEN
      INSERT INTO public.audit_warning
          (rule, business_id, business_access_id, benefit_code_id, purchase_id, detail, dedupe_key)
        VALUES ('heavy_validity', NEW.business_id, NEW.registered_by, NEW.benefit_code_id, NEW.id,
          jsonb_build_object('purchases', v_count),
          'heavy_validity:' || NEW.benefit_code_id)
        ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
    END IF;

    SELECT min(abs(extract(epoch FROM p.device_time - NEW.device_time)))::integer INTO v_gap
      FROM public.purchase p
     WHERE p.benefit_code_id = NEW.benefit_code_id
       AND p.business_id = NEW.business_id
       AND p.id <> NEW.id
       AND p.cancelled_at IS NULL
       AND p.device_time BETWEEN NEW.device_time - interval '10 minutes'
                             AND NEW.device_time + interval '10 minutes';
    IF v_gap IS NOT NULL THEN
      INSERT INTO public.audit_warning
          (rule, business_id, business_access_id, benefit_code_id, purchase_id, detail, dedupe_key)
        VALUES ('heavy_same_business', NEW.business_id, NEW.registered_by, NEW.benefit_code_id, NEW.id,
          jsonb_build_object('day', v_day, 'minutes', ceil(v_gap / 60.0)::integer),
          'heavy_same_business:' || NEW.benefit_code_id || ':' || NEW.business_id || ':' || v_day)
        ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
    END IF;
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
CREATE TRIGGER purchase_heavy_use AFTER INSERT ON purchase
  FOR EACH ROW EXECUTE FUNCTION purchase_heavy_use();
--> statement-breakpoint
-- Spec 033 (research R3, R4): staff's invoice review. No row is «Por revisar»; staff insert one,
-- and the only change after is from «Aclaración pedida» to «Factura correcta».
ALTER TABLE purchase_review ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE purchase_review FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY purchase_review_system ON purchase_review FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY purchase_review_staff_read ON purchase_review FOR SELECT TO guidesk_app
  USING (app_is_staff());
--> statement-breakpoint
CREATE POLICY purchase_review_staff_insert ON purchase_review FOR INSERT TO guidesk_app
  WITH CHECK (app_is_staff());
--> statement-breakpoint
CREATE POLICY purchase_review_staff_update ON purchase_review FOR UPDATE TO guidesk_app
  USING (app_is_staff() AND status = 'clarification')
  WITH CHECK (app_is_staff() AND status = 'correct');
--> statement-breakpoint
GRANT SELECT, INSERT ON purchase_review TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (status, reviewed_by, reviewed_at) ON purchase_review TO guidesk_app;
--> statement-breakpoint
-- Spec 033 FR-015 (research R4): staff close an open warning with a note; it never reopens.
CREATE POLICY audit_warning_staff_review ON audit_warning FOR UPDATE TO guidesk_app
  USING (app_is_staff() AND status = 'open')
  WITH CHECK (app_is_staff() AND status = 'reviewed');
--> statement-breakpoint
GRANT UPDATE (status, reviewed_by, reviewed_at, note) ON audit_warning TO guidesk_app;
--> statement-breakpoint
-- Spec 033 FR-026 (research R4): staff close a pending report with a note; it never reopens.
CREATE POLICY missing_purchase_report_staff_review ON missing_purchase_report FOR UPDATE TO guidesk_app
  USING (app_is_staff() AND status = 'pending')
  WITH CHECK (app_is_staff() AND status = 'reviewed');
--> statement-breakpoint
GRANT UPDATE (status, reviewed_by, reviewed_at, review_note) ON missing_purchase_report TO guidesk_app;
