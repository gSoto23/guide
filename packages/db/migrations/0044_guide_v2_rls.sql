-- Row-level security, grants and triggers for spec 026 (data model).
--
-- * workspace_contact: every member of the request's workspace reads it (the requests page and the
--   guest guide's contact); owners and admins of an active workspace insert and update it. The
--   guest guide reads it in the system context.
-- * property designated codes: a card code must be a locked value of the same property with the
--   matching kind. The check runs as the definer, so it holds whoever writes (request or job).
--
-- Every function sets search_path = pg_catalog, public and qualifies its names (see 0042).
--> statement-breakpoint
ALTER TABLE workspace_contact ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE workspace_contact FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY workspace_contact_system ON workspace_contact FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY workspace_contact_read ON workspace_contact FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IS NOT NULL);
--> statement-breakpoint
-- app_can_manage_assistant (0027) is the owner-or-admin-of-an-active-workspace check.
CREATE POLICY workspace_contact_insert ON workspace_contact FOR INSERT TO guidesk_app
  WITH CHECK (app_can_manage_assistant(workspace_id));
--> statement-breakpoint
CREATE POLICY workspace_contact_update ON workspace_contact FOR UPDATE TO guidesk_app
  USING (app_can_manage_assistant(workspace_id))
  WITH CHECK (app_can_manage_assistant(workspace_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON workspace_contact TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (whatsapp_number, whatsapp_enabled, email, email_enabled, urgent_phone, version,
  updated_by, updated_at) ON workspace_contact TO guidesk_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION property_card_codes_match() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.gate_code_field_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.restricted_value r
      WHERE r.id = NEW.gate_code_field_id AND r.property_id = NEW.id AND r.kind = 'gate_code'
    ) THEN
      RAISE EXCEPTION 'gate_code_field_id does not match' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.lockbox_code_field_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.restricted_value r
      WHERE r.id = NEW.lockbox_code_field_id AND r.property_id = NEW.id AND r.kind = 'lockbox_code'
    ) THEN
      RAISE EXCEPTION 'lockbox_code_field_id does not match' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.wifi_password_field_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.restricted_value r
      WHERE r.id = NEW.wifi_password_field_id AND r.property_id = NEW.id AND r.kind = 'wifi_password'
    ) THEN
      RAISE EXCEPTION 'wifi_password_field_id does not match' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION property_card_codes_match() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER property_card_codes_match
  BEFORE INSERT OR UPDATE OF gate_code_field_id, lockbox_code_field_id, wifi_password_field_id ON property
  FOR EACH ROW EXECUTE FUNCTION property_card_codes_match();
