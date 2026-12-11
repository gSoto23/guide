-- Spec 031: statements, host earnings and payouts (data model, research D7–D10, ADR-0012).
--
-- * business_statement: one per business and month, written by the month close (the system role).
--   The business's owner access reads it (cashiers never: founder decision of 2026-12-10); staff
--   read it and change only its payment and call columns.
-- * business_statement_line: append-only; written only by the close.
-- * host_earning: append-only; written only by purchase_host_earning below. Workspace owners and
--   admins read their own (never the invitado); staff read all.
-- * payout_batch, payout, payout_line: staff freeze and settle payouts; the lines are links, deleted
--   only when a payout is released, so the ledger itself never changes.
-- * payout_details: restricted (SEC-26). The application role never reads the ciphertext: the bank
--   export decrypts through the system handle after the staff step-up.

ALTER TABLE business_statement ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE business_statement FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY business_statement_system ON business_statement FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY business_statement_owner_read ON business_statement FOR SELECT TO guidesk_app
  USING (business_id = app_current_business_id() AND (SELECT app_business_role()) = 'owner');
--> statement-breakpoint
CREATE POLICY business_statement_staff_read ON business_statement FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
CREATE POLICY business_statement_staff_update ON business_statement FOR UPDATE TO guidesk_app
  USING (app_is_staff()) WITH CHECK (app_is_staff());
--> statement-breakpoint
GRANT SELECT ON business_statement TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (status, paid_on, paid_method, paid_by, called_at, called_by, call_note) ON business_statement TO guidesk_app;
--> statement-breakpoint
CREATE SEQUENCE statement_invoice_seq;
--> statement-breakpoint
ALTER TABLE business_statement_line ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE business_statement_line FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY business_statement_line_system ON business_statement_line FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY business_statement_line_owner_read ON business_statement_line FOR SELECT TO guidesk_app
  USING (EXISTS (
    SELECT 1 FROM business_statement s
    WHERE s.id = statement_id AND s.business_id = app_current_business_id()
      AND (SELECT app_business_role()) = 'owner'
  ));
--> statement-breakpoint
CREATE POLICY business_statement_line_staff_read ON business_statement_line FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT ON business_statement_line TO guidesk_app;
--> statement-breakpoint
ALTER TABLE host_earning ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE host_earning FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY host_earning_system ON host_earning FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY host_earning_workspace_read ON host_earning FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IN ('owner', 'admin'));
--> statement-breakpoint
CREATE POLICY host_earning_staff_read ON host_earning FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT ON host_earning TO guidesk_app;
--> statement-breakpoint
ALTER TABLE payout_batch ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE payout_batch FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY payout_batch_system ON payout_batch FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY payout_batch_staff ON payout_batch FOR ALL TO guidesk_app
  USING (app_is_staff()) WITH CHECK (app_is_staff());
--> statement-breakpoint
GRANT SELECT, INSERT ON payout_batch TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (status, export_count, last_exported_at, closed_at) ON payout_batch TO guidesk_app;
--> statement-breakpoint
ALTER TABLE payout ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE payout FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY payout_system ON payout FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY payout_staff ON payout FOR ALL TO guidesk_app
  USING (app_is_staff()) WITH CHECK (app_is_staff());
--> statement-breakpoint
CREATE POLICY payout_workspace_read ON payout FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IN ('owner', 'admin'));
--> statement-breakpoint
GRANT SELECT, INSERT ON payout TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (status, paid_on, paid_by) ON payout TO guidesk_app;
--> statement-breakpoint
ALTER TABLE payout_line ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE payout_line FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY payout_line_system ON payout_line FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY payout_line_staff ON payout_line FOR ALL TO guidesk_app
  USING (app_is_staff()) WITH CHECK (app_is_staff());
--> statement-breakpoint
CREATE POLICY payout_line_workspace_read ON payout_line FOR SELECT TO guidesk_app
  USING (EXISTS (
    SELECT 1 FROM payout p
    WHERE p.id = payout_id AND p.workspace_id = app_current_workspace_id()
      AND app_current_workspace_role() IN ('owner', 'admin')
  ));
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON payout_line TO guidesk_app;
--> statement-breakpoint
ALTER TABLE payout_details ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE payout_details FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY payout_details_system ON payout_details FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY payout_details_workspace ON payout_details FOR ALL TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IN ('owner', 'admin'))
  WITH CHECK (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IN ('owner', 'admin'));
--> statement-breakpoint
CREATE POLICY payout_details_staff_read ON payout_details FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
-- No SELECT on details_ciphertext or data_key_id: only the hint is readable (SEC-26).
GRANT SELECT (workspace_id, method, hint, changed_at, changed_by) ON payout_details TO guidesk_app;
--> statement-breakpoint
GRANT INSERT (workspace_id, method, details_ciphertext, data_key_id, hint, changed_at, changed_by) ON payout_details TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (method, details_ciphertext, data_key_id, hint, changed_at, changed_by) ON payout_details TO guidesk_app;
--> statement-breakpoint
-- Each purchase credits the host's share; a correction or a cancellation appends the difference,
-- so a purchase's entries always add up to its current share (research D7, like purchase_points).
-- The first positive entry is always the 'purchase' one, even when a correction brings a share of
-- 0 above it, so Ganancias lists every purchase that has a share (audit S1, 2026-12-11).
CREATE OR REPLACE FUNCTION purchase_host_earning() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_property uuid;
    v_target integer;
    v_held integer;
    v_first boolean;
  BEGIN
    IF NEW.workspace_id IS NULL THEN
      RETURN NULL;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.cancelled_at IS NOT DISTINCT FROM OLD.cancelled_at
      AND NEW.total_crc = OLD.total_crc AND NEW.host_commission_crc = OLD.host_commission_crc THEN
      RETURN NULL;
    END IF;
    v_target := CASE WHEN NEW.cancelled_at IS NULL THEN NEW.host_commission_crc ELSE 0 END;
    SELECT coalesce(sum(e.amount_crc), 0), NOT bool_or(e.source = 'purchase') IS TRUE
      INTO v_held, v_first
      FROM public.host_earning e WHERE e.purchase_id = NEW.id;
    IF v_target = v_held THEN
      RETURN NULL;
    END IF;
    SELECT s.property_id INTO v_property
      FROM public.benefit_code c JOIN public.stay s ON s.id = c.stay_id
      WHERE c.id = NEW.benefit_code_id;
    INSERT INTO public.host_earning (workspace_id, purchase_id, property_id, business_id, amount_crc, source, earned_at)
      VALUES (NEW.workspace_id, NEW.id, v_property, NEW.business_id, v_target - v_held,
        CASE WHEN v_first AND v_target > v_held THEN 'purchase' ELSE 'correction' END, NEW.device_time);
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION purchase_host_earning() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER purchase_host_earning
  AFTER INSERT OR UPDATE ON purchase
  FOR EACH ROW EXECUTE FUNCTION purchase_host_earning();
--> statement-breakpoint
-- Audit SEC-P3-01 (ADR-0012): a purchase's time is clamped between its validation and its
-- arrival, so a phone clock set in the past can't date a purchase, and the host share this spec
-- pays on it, before the code was validated. Two changes: purchase_guard (0056) raises an earlier
-- device time to the validation's time, and purchase_points (0052) still writes `device_time_odd`
-- for it, now seen as a device time equal to the validation's (like the upper clamp at arrival
-- plus 5 minutes).
CREATE OR REPLACE FUNCTION purchase_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_validation public.code_validation%ROWTYPE;
    v_offer public.business_offer%ROWTYPE;
    v_photo public.invoice_photo%ROWTYPE;
  BEGIN
    IF TG_OP = 'INSERT' THEN
      SELECT * INTO v_validation FROM public.code_validation v WHERE v.id = NEW.validation_id;
      IF NOT FOUND OR v_validation.business_id <> NEW.business_id THEN
        RAISE EXCEPTION 'validation_not_found' USING ERRCODE = 'check_violation';
      END IF;
      IF v_validation.result NOT IN ('valid', 'booking') OR v_validation.benefit_code_id IS NULL THEN
        RAISE EXCEPTION 'validation_not_valid' USING ERRCODE = 'check_violation';
      END IF;
      IF v_validation.offer_id IS NULL THEN
        RAISE EXCEPTION 'no_offer' USING ERRCODE = 'check_violation';
      END IF;
      NEW.received_at := now();
      IF NEW.device_time > NEW.received_at + interval '5 minutes' THEN
        NEW.device_time := NEW.received_at + interval '5 minutes';
      END IF;
      IF NEW.device_time < v_validation.created_at THEN
        NEW.device_time := v_validation.created_at;
      END IF;
      IF NEW.device_time >= v_validation.created_at + interval '24 hours' THEN
        RAISE EXCEPTION 'validation_expired' USING ERRCODE = 'check_violation';
      END IF;
      IF v_validation.result = 'booking' AND NOT EXISTS (
        SELECT 1 FROM public.booking b
        WHERE b.id = v_validation.booking_id
          AND NEW.device_time < b.over_at + interval '24 hours'
      ) THEN
        RAISE EXCEPTION 'validation_expired' USING ERRCODE = 'check_violation';
      END IF;
      SELECT * INTO v_offer FROM public.business_offer o WHERE o.id = v_validation.offer_id;
      SELECT * INTO v_photo FROM public.invoice_photo p WHERE p.id = NEW.invoice_photo_id;
      IF NOT FOUND OR v_photo.validation_id <> NEW.validation_id OR v_photo.status = 'rejected' THEN
        RAISE EXCEPTION 'photo_not_found' USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.latitude IS NULL THEN
        RAISE EXCEPTION 'location_required' USING ERRCODE = 'check_violation';
      END IF;
      NEW.benefit_code_id := v_validation.benefit_code_id;
      NEW.workspace_id := v_validation.workspace_id;
      NEW.code := v_validation.code;
      NEW.offer_id := v_offer.id;
      NEW.guest_discount_bp := v_offer.guest_discount_bp;
      NEW.guidesk_commission_bp := v_offer.guidesk_commission_bp;
      NEW.host_commission_bp := v_offer.host_commission_bp;
      NEW.corrected_at := NULL;
      NEW.cancelled_at := NULL;
      NEW.location_purged_at := NULL;
      RETURN NEW;
    END IF;
    IF current_user <> 'guidesk_app' THEN
      RETURN NEW;
    END IF;
    IF OLD.cancelled_at IS NOT NULL THEN
      RAISE EXCEPTION 'purchase_cancelled' USING ERRCODE = 'check_violation';
    END IF;
    IF now() >= OLD.received_at + interval '30 minutes' THEN
      RAISE EXCEPTION 'correction_closed' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.invoice_photo_id <> OLD.invoice_photo_id THEN
      SELECT * INTO v_photo FROM public.invoice_photo p WHERE p.id = NEW.invoice_photo_id;
      IF NOT FOUND OR v_photo.validation_id <> OLD.validation_id OR v_photo.status = 'rejected' THEN
        RAISE EXCEPTION 'photo_not_found' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF NEW.cancelled_at IS NOT NULL THEN
      NEW.cancelled_at := now();
      NEW.total_crc := OLD.total_crc;
      NEW.invoice_photo_id := OLD.invoice_photo_id;
      NEW.corrected_at := OLD.corrected_at;
    ELSIF NEW.total_crc <> OLD.total_crc OR NEW.invoice_photo_id <> OLD.invoice_photo_id THEN
      NEW.corrected_at := now();
    ELSE
      NEW.corrected_at := OLD.corrected_at;
    END IF;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION purchase_points() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_validated_at timestamptz;
    v_target integer;
    v_held integer;
    v_delta integer;
    v_balance integer;
  BEGIN
    IF NEW.benefit_code_id IS NULL OR NEW.workspace_id IS NULL THEN
      RETURN NULL;
    END IF;
    IF TG_OP = 'INSERT' THEN
      IF NEW.total_crc / 1000 > 0 THEN
        INSERT INTO public.points_entry (workspace_id, benefit_code_id, points, source, purchase_id)
          VALUES (NEW.workspace_id, NEW.benefit_code_id, NEW.total_crc / 1000, 'purchase', NEW.id);
      END IF;
      SELECT v.created_at INTO v_validated_at FROM public.code_validation v WHERE v.id = NEW.validation_id;
      IF NEW.device_time <= v_validated_at OR NEW.device_time = NEW.received_at + interval '5 minutes' THEN
        INSERT INTO public.audit_warning (rule, business_id, business_access_id, benefit_code_id, purchase_id, detail)
          VALUES ('device_time_odd', NEW.business_id, NEW.registered_by, NEW.benefit_code_id, NEW.id,
            jsonb_build_object('validatedAt', v_validated_at, 'deviceTime', NEW.device_time, 'receivedAt', NEW.received_at));
      END IF;
      RETURN NULL;
    END IF;
    IF OLD.cancelled_at IS NULL AND NEW.cancelled_at IS NOT NULL THEN
      v_target := 0;
    ELSIF NEW.cancelled_at IS NULL AND NEW.total_crc <> OLD.total_crc THEN
      v_target := NEW.total_crc / 1000;
    ELSE
      RETURN NULL;
    END IF;
    PERFORM 1 FROM public.benefit_code c WHERE c.id = NEW.benefit_code_id FOR UPDATE;
    SELECT coalesce(sum(e.points), 0) INTO v_held FROM public.points_entry e WHERE e.purchase_id = NEW.id;
    v_delta := v_target - v_held;
    IF v_delta = 0 THEN
      RETURN NULL;
    END IF;
    IF v_delta < 0 THEN
      SELECT coalesce(sum(e.points), 0) INTO v_balance FROM public.points_entry e
        WHERE e.benefit_code_id = NEW.benefit_code_id;
      IF v_balance + v_delta < 0 THEN
        INSERT INTO public.audit_warning (rule, business_id, business_access_id, benefit_code_id, purchase_id, detail)
          VALUES ('points_shortfall', NEW.business_id, NEW.registered_by, NEW.benefit_code_id, NEW.id,
            jsonb_build_object('missingPoints', -(v_balance + v_delta)));
        v_delta := -v_balance;
      END IF;
    END IF;
    IF v_delta <> 0 THEN
      INSERT INTO public.points_entry (workspace_id, benefit_code_id, points, source, purchase_id)
        VALUES (NEW.workspace_id, NEW.benefit_code_id, v_delta, 'correction', NEW.id);
    END IF;
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
-- Purchases made before this migration (staging test data) get their shares now.
INSERT INTO host_earning (workspace_id, purchase_id, property_id, business_id, amount_crc, source, earned_at)
  SELECT p.workspace_id, p.id, s.property_id, p.business_id, p.host_commission_crc, 'purchase',
    greatest(p.device_time, v.created_at)
  FROM purchase p
  JOIN code_validation v ON v.id = p.validation_id
  LEFT JOIN benefit_code c ON c.id = p.benefit_code_id
  LEFT JOIN stay s ON s.id = c.stay_id
  WHERE p.workspace_id IS NOT NULL AND p.cancelled_at IS NULL AND p.host_commission_crc > 0;
--> statement-breakpoint
-- Audit B3 (2026-12-11): a paid payout and its lines never change, so a share can't leave a paid
-- payout and be frozen and paid again. A payout moves only from pending to paid or released, a
-- batch only from pending to closed, and lines leave only a released payout (as «Marcar como
-- pagados» does) and are never edited. A purge or a deleted staff account may still clear
-- workspace_id, paid_by or created_by (ON DELETE SET NULL). Corrections are new earning entries.
CREATE OR REPLACE FUNCTION payout_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.batch_id <> OLD.batch_id OR NEW.amount_crc <> OLD.amount_crc
      OR NEW.details_hint <> OLD.details_hint OR NEW.created_at <> OLD.created_at
      OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id AND NEW.workspace_id IS NOT NULL
      OR NEW.paid_by IS DISTINCT FROM OLD.paid_by AND NEW.paid_by IS NOT NULL AND OLD.status <> 'pending'
      OR OLD.status <> 'pending' AND (NEW.status <> OLD.status OR NEW.paid_on IS DISTINCT FROM OLD.paid_on)
      OR OLD.status = 'pending' AND NEW.status NOT IN ('pending', 'paid', 'released') THEN
      RAISE EXCEPTION 'payout % is %: only pending to paid or released', OLD.id, OLD.status
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
CREATE TRIGGER payout_guard BEFORE UPDATE ON payout
  FOR EACH ROW EXECUTE FUNCTION payout_guard();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION payout_batch_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.payout_on <> OLD.payout_on OR NEW.created_at <> OLD.created_at
      OR NEW.created_by IS DISTINCT FROM OLD.created_by AND NEW.created_by IS NOT NULL
      OR OLD.status = 'closed' AND (NEW.status <> 'closed' OR NEW.closed_at <> OLD.closed_at
        OR NEW.export_count <> OLD.export_count
        OR NEW.last_exported_at IS DISTINCT FROM OLD.last_exported_at) THEN
      RAISE EXCEPTION 'payout batch % is %: only pending to closed', OLD.id, OLD.status
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
CREATE TRIGGER payout_batch_guard BEFORE UPDATE ON payout_batch
  FOR EACH ROW EXECUTE FUNCTION payout_batch_guard();
--> statement-breakpoint
-- A payout's lines are read here with the definer's rights, so the check holds for staff and the
-- system handle alike. Deleting a paid or pending payout cascades to its lines and is refused
-- with them: once the payout row is gone, there is no released parent.
CREATE OR REPLACE FUNCTION payout_line_guard() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF TG_OP = 'UPDATE' OR NOT EXISTS (
      SELECT 1 FROM public.payout p WHERE p.id = OLD.payout_id AND p.status = 'released'
    ) THEN
      RAISE EXCEPTION 'payout lines change only by releasing their payout'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION payout_line_guard() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER payout_line_guard BEFORE UPDATE OR DELETE ON payout_line
  FOR EACH ROW EXECUTE FUNCTION payout_line_guard();
