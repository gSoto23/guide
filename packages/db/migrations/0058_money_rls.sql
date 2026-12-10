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
CREATE OR REPLACE FUNCTION purchase_host_earning() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_property uuid;
    v_target integer;
    v_held integer;
  BEGIN
    IF NEW.workspace_id IS NULL THEN
      RETURN NULL;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.cancelled_at IS NOT DISTINCT FROM OLD.cancelled_at
      AND NEW.total_crc = OLD.total_crc THEN
      RETURN NULL;
    END IF;
    v_target := CASE WHEN NEW.cancelled_at IS NULL THEN NEW.host_commission_crc ELSE 0 END;
    SELECT coalesce(sum(e.amount_crc), 0) INTO v_held FROM public.host_earning e WHERE e.purchase_id = NEW.id;
    IF v_target = v_held THEN
      RETURN NULL;
    END IF;
    SELECT s.property_id INTO v_property
      FROM public.benefit_code c JOIN public.stay s ON s.id = c.stay_id
      WHERE c.id = NEW.benefit_code_id;
    INSERT INTO public.host_earning (workspace_id, purchase_id, property_id, business_id, amount_crc, source, earned_at)
      VALUES (NEW.workspace_id, NEW.id, v_property, NEW.business_id, v_target - v_held,
        CASE WHEN TG_OP = 'INSERT' THEN 'purchase' ELSE 'correction' END, NEW.device_time);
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
-- Purchases made before this migration (staging test data) get their shares now.
INSERT INTO host_earning (workspace_id, purchase_id, property_id, business_id, amount_crc, source, earned_at)
  SELECT p.workspace_id, p.id, s.property_id, p.business_id, p.host_commission_crc, 'purchase', p.device_time
  FROM purchase p
  LEFT JOIN benefit_code c ON c.id = p.benefit_code_id
  LEFT JOIN stay s ON s.id = c.stay_id
  WHERE p.workspace_id IS NOT NULL AND p.cancelled_at IS NULL AND p.host_commission_crc > 0;
