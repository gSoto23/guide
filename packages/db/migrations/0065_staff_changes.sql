CREATE TABLE "purchase_staff_change" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purchase_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"total_before" integer NOT NULL,
	"total_after" integer,
	"reason" text NOT NULL,
	"changed_by" text,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_staff_change_kind_valid" CHECK ("purchase_staff_change"."kind" IN ('correction', 'cancellation')),
	CONSTRAINT "purchase_staff_change_totals" CHECK ("purchase_staff_change"."total_before" BETWEEN 1 AND 5000000
        AND CASE "purchase_staff_change"."kind"
          WHEN 'correction' THEN "purchase_staff_change"."total_after" BETWEEN 1 AND 5000000
            AND "purchase_staff_change"."total_after" <> "purchase_staff_change"."total_before"
          ELSE "purchase_staff_change"."total_after" IS NULL
        END),
	CONSTRAINT "purchase_staff_change_reason_length" CHECK (char_length("purchase_staff_change"."reason") BETWEEN 1 AND 500)
);
--> statement-breakpoint
CREATE TABLE "redemption_reversal" (
	"redemption_id" uuid PRIMARY KEY NOT NULL,
	"reason" text NOT NULL,
	"reversed_by" text,
	"reversed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "redemption_reversal_reason_length" CHECK (char_length("redemption_reversal"."reason") BETWEEN 1 AND 500)
);
--> statement-breakpoint
ALTER TABLE "points_entry" DROP CONSTRAINT "points_entry_source_valid";--> statement-breakpoint
ALTER TABLE "points_entry" DROP CONSTRAINT "points_entry_source_link";--> statement-breakpoint
ALTER TABLE "business_statement_line" DROP CONSTRAINT "business_statement_line_kind_valid";--> statement-breakpoint
ALTER TABLE "business_statement_line" DROP CONSTRAINT "business_statement_line_shape";--> statement-breakpoint
DROP INDEX "business_statement_line_redemption_uq";--> statement-breakpoint
ALTER TABLE "purchase_staff_change" ADD CONSTRAINT "purchase_staff_change_purchase_id_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchase"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_staff_change" ADD CONSTRAINT "purchase_staff_change_changed_by_user_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption_reversal" ADD CONSTRAINT "redemption_reversal_redemption_id_redemption_id_fk" FOREIGN KEY ("redemption_id") REFERENCES "public"."redemption"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption_reversal" ADD CONSTRAINT "redemption_reversal_reversed_by_user_id_fk" FOREIGN KEY ("reversed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "purchase_staff_change_purchase_idx" ON "purchase_staff_change" USING btree ("purchase_id","changed_at");--> statement-breakpoint
CREATE INDEX "purchase_staff_change_changed_by_idx" ON "purchase_staff_change" USING btree ("changed_by") WHERE "purchase_staff_change"."changed_by" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "redemption_reversal_reversed_by_idx" ON "redemption_reversal" USING btree ("reversed_by") WHERE "redemption_reversal"."reversed_by" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "redemption_reversal_reversed_at_idx" ON "redemption_reversal" USING btree ("reversed_at");--> statement-breakpoint
CREATE INDEX "redemption_created_idx" ON "redemption" USING btree ("created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "business_statement_line_redemption_uq" ON "business_statement_line" USING btree ("redemption_id","kind");--> statement-breakpoint
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_source_valid" CHECK ("points_entry"."source" IN ('purchase', 'redemption', 'correction', 'reversal'));--> statement-breakpoint
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_source_link" CHECK (("points_entry"."source" = 'purchase' AND "points_entry"."points" > 0 AND "points_entry"."redemption_id" IS NULL)
        OR ("points_entry"."source" = 'correction' AND "points_entry"."purchase_id" IS NOT NULL AND "points_entry"."redemption_id" IS NULL)
        OR ("points_entry"."source" = 'redemption' AND "points_entry"."points" < 0 AND "points_entry"."purchase_id" IS NULL)
        OR ("points_entry"."source" = 'reversal' AND "points_entry"."points" > 0 AND "points_entry"."redemption_id" IS NOT NULL
          AND "points_entry"."purchase_id" IS NULL));--> statement-breakpoint
ALTER TABLE "business_statement_line" ADD CONSTRAINT "business_statement_line_kind_valid" CHECK ("business_statement_line"."kind" IN ('purchase', 'adjustment', 'credit', 'reversal'));--> statement-breakpoint
ALTER TABLE "business_statement_line" ADD CONSTRAINT "business_statement_line_shape" CHECK (CASE "business_statement_line"."kind"
        WHEN 'purchase' THEN "business_statement_line"."purchase_id" IS NOT NULL AND "business_statement_line"."redemption_id" IS NULL
          AND "business_statement_line"."note" IS NULL AND "business_statement_line"."made_month" IS NULL AND "business_statement_line"."amount_crc" >= 0
        WHEN 'adjustment' THEN "business_statement_line"."purchase_id" IS NOT NULL AND "business_statement_line"."redemption_id" IS NULL
          AND "business_statement_line"."note" IN ('late', 'correction') AND "business_statement_line"."made_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
        WHEN 'reversal' THEN "business_statement_line"."redemption_id" IS NOT NULL AND "business_statement_line"."purchase_id" IS NULL
          AND "business_statement_line"."note" IS NULL AND "business_statement_line"."made_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' AND "business_statement_line"."amount_crc" >= 0
        ELSE "business_statement_line"."redemption_id" IS NOT NULL AND "business_statement_line"."purchase_id" IS NULL
          AND "business_statement_line"."note" IS NULL AND "business_statement_line"."made_month" IS NULL AND "business_statement_line"."amount_crc" >= 0
      END);--> statement-breakpoint
-- Spec 033b (research R1, R2): staff change a purchase by inserting a row. The check locks the
-- purchase and refuses a cancelled one, a total that is not the one staff saw, and a correction to
-- the same total. Definer rights: staff have no update right on purchase.
CREATE OR REPLACE FUNCTION purchase_staff_change_check() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_purchase public.purchase%ROWTYPE;
  BEGIN
    SELECT * INTO v_purchase FROM public.purchase p WHERE p.id = NEW.purchase_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'not_found' USING ERRCODE = 'check_violation';
    END IF;
    IF v_purchase.cancelled_at IS NOT NULL THEN
      RAISE EXCEPTION 'purchase_cancelled' USING ERRCODE = 'check_violation';
    END IF;
    IF v_purchase.total_crc <> NEW.total_before THEN
      RAISE EXCEPTION 'total_changed' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.kind = 'correction' AND NEW.total_after = v_purchase.total_crc THEN
      RAISE EXCEPTION 'same_total' USING ERRCODE = 'check_violation';
    END IF;
    NEW.changed_at := now();
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION purchase_staff_change_check() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER purchase_staff_change_check
  BEFORE INSERT ON purchase_staff_change
  FOR EACH ROW EXECUTE FUNCTION purchase_staff_change_check();
--> statement-breakpoint
-- Applies the change as the owner, so purchase_guard's 30-minute window (for the application role)
-- is not in the way and stays as it is for businesses (AC-SEC-006). The purchase's own triggers
-- then move the points, the host's share and the booking, as for a business's change (FR-004).
CREATE OR REPLACE FUNCTION purchase_staff_change_apply() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.kind = 'correction' THEN
      UPDATE public.purchase SET total_crc = NEW.total_after, corrected_at = now()
        WHERE id = NEW.purchase_id;
    ELSE
      UPDATE public.purchase SET cancelled_at = now() WHERE id = NEW.purchase_id;
    END IF;
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION purchase_staff_change_apply() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER purchase_staff_change_apply
  AFTER INSERT ON purchase_staff_change
  FOR EACH ROW EXECUTE FUNCTION purchase_staff_change_apply();
--> statement-breakpoint
-- Spec 033b (research R4): a reversal names an existing redemption and is stamped now; the primary
-- key makes it once per redemption.
CREATE OR REPLACE FUNCTION redemption_reversal_stamp() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    PERFORM 1 FROM public.redemption r WHERE r.id = NEW.redemption_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'not_found' USING ERRCODE = 'check_violation';
    END IF;
    NEW.reversed_at := now();
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION redemption_reversal_stamp() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER redemption_reversal_stamp
  BEFORE INSERT ON redemption_reversal
  FOR EACH ROW EXECUTE FUNCTION redemption_reversal_stamp();
--> statement-breakpoint
-- The guest gets the redemption's points back in one entry (FR-008), while the code exists.
CREATE OR REPLACE FUNCTION redemption_reversal_points() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_redemption public.redemption%ROWTYPE;
  BEGIN
    SELECT * INTO v_redemption FROM public.redemption r WHERE r.id = NEW.redemption_id;
    IF v_redemption.benefit_code_id IS NOT NULL AND v_redemption.workspace_id IS NOT NULL THEN
      INSERT INTO public.points_entry (workspace_id, benefit_code_id, points, source, redemption_id)
        VALUES (v_redemption.workspace_id, v_redemption.benefit_code_id, v_redemption.points,
          'reversal', v_redemption.id);
    END IF;
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION redemption_reversal_points() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER redemption_reversal_points
  AFTER INSERT ON redemption_reversal
  FOR EACH ROW EXECUTE FUNCTION redemption_reversal_points();
--> statement-breakpoint
-- Both tables are append-only for the application role (FR-005, FR-010).
CREATE TRIGGER purchase_staff_change_immutable BEFORE UPDATE OR DELETE ON purchase_staff_change
  FOR EACH ROW EXECUTE FUNCTION provider_rows_immutable();
--> statement-breakpoint
CREATE TRIGGER redemption_reversal_immutable BEFORE UPDATE OR DELETE ON redemption_reversal
  FOR EACH ROW EXECUTE FUNCTION provider_rows_immutable();
--> statement-breakpoint
-- Staff read and insert, as themselves (FR-020). A business reads the reversals of its own
-- redemptions, so Estado's running month leaves them out (research R5).
ALTER TABLE purchase_staff_change ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE purchase_staff_change FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY purchase_staff_change_system ON purchase_staff_change FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY purchase_staff_change_staff_read ON purchase_staff_change FOR SELECT TO guidesk_app
  USING (app_is_staff());
--> statement-breakpoint
CREATE POLICY purchase_staff_change_staff_insert ON purchase_staff_change FOR INSERT TO guidesk_app
  WITH CHECK (app_is_staff() AND changed_by = app_current_user_id());
--> statement-breakpoint
GRANT SELECT, INSERT ON purchase_staff_change TO guidesk_app;
--> statement-breakpoint
ALTER TABLE redemption_reversal ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE redemption_reversal FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY redemption_reversal_system ON redemption_reversal FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY redemption_reversal_staff_read ON redemption_reversal FOR SELECT TO guidesk_app
  USING (app_is_staff());
--> statement-breakpoint
CREATE POLICY redemption_reversal_business_read ON redemption_reversal FOR SELECT TO guidesk_app
  USING (redemption_id IN (SELECT r.id FROM redemption r));
--> statement-breakpoint
CREATE POLICY redemption_reversal_staff_insert ON redemption_reversal FOR INSERT TO guidesk_app
  WITH CHECK (app_is_staff() AND reversed_by = app_current_user_id());
--> statement-breakpoint
GRANT SELECT, INSERT ON redemption_reversal TO guidesk_app;
--> statement-breakpoint
-- Staff read a redemption's items to decide on a reversal (FR-016); until now only the shop could.
CREATE POLICY redemption_item_staff_read ON redemption_item FOR SELECT TO guidesk_app
  USING (app_is_staff());
