-- Row-level security, grants, triggers and seed rows for spec 027 (data model, research R3, R4, R8).
--
-- * app_is_staff(): true when the request's user has the staff flag. It reads "user" as the
--   definer, so the policies below depend on the database, not on a request setting.
-- * Network tables (zone, business, business_offer, business_access, network_image, souvenir):
--   staff only. network_setting: every application session reads it (hosts' requests read the
--   AI-help cap); staff update it. ai_help_usage: the request's workspace.
-- * admin_action: staff insert their own rows and read them; nobody updates or deletes them.
-- * business_offer: a version is never updated; it is deleted only before it starts.
--
-- Every function sets search_path = pg_catalog, public and qualifies its names (see 0042).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_is_staff() RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT coalesce(
      (SELECT u.is_staff FROM public."user" u WHERE u.id = public.app_current_user_id()),
      false
    )
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_is_staff() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_is_staff() TO guidesk_app;
--> statement-breakpoint
ALTER TABLE zone ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE zone FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY zone_system ON zone FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY zone_staff_read ON zone FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT ON zone TO guidesk_app;
--> statement-breakpoint
ALTER TABLE business ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE business FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY business_system ON business FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY business_staff ON business FOR ALL TO guidesk_app
  USING (app_is_staff()) WITH CHECK (app_is_staff());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON business TO guidesk_app;
--> statement-breakpoint
ALTER TABLE business_offer ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE business_offer FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY business_offer_system ON business_offer FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY business_offer_staff ON business_offer FOR ALL TO guidesk_app
  USING (app_is_staff()) WITH CHECK (app_is_staff());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON business_offer TO guidesk_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION business_offer_reject_changes() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF TG_OP = 'DELETE' AND OLD.valid_from > now() THEN
      RETURN OLD;
    END IF;
    RAISE EXCEPTION 'business_offer versions are immutable; only a version that has not started can be deleted'
      USING ERRCODE = 'check_violation';
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION business_offer_reject_changes() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER business_offer_immutable
  BEFORE UPDATE OR DELETE ON business_offer
  FOR EACH ROW EXECUTE FUNCTION business_offer_reject_changes();
--> statement-breakpoint
ALTER TABLE business_access ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE business_access FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY business_access_system ON business_access FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY business_access_staff ON business_access FOR ALL TO guidesk_app
  USING (app_is_staff()) WITH CHECK (app_is_staff());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON business_access TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (role, updated_at) ON business_access TO guidesk_app;
--> statement-breakpoint
ALTER TABLE network_image ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE network_image FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY network_image_system ON network_image FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY network_image_staff ON network_image FOR ALL TO guidesk_app
  USING (app_is_staff()) WITH CHECK (app_is_staff());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON network_image TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (position, status) ON network_image TO guidesk_app;
--> statement-breakpoint
ALTER TABLE souvenir ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE souvenir FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY souvenir_system ON souvenir FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY souvenir_staff ON souvenir FOR ALL TO guidesk_app
  USING (app_is_staff()) WITH CHECK (app_is_staff());
--> statement-breakpoint
GRANT SELECT, INSERT ON souvenir TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (shop_id, name, points, cost_crc, active, image_id, revision, updated_at)
  ON souvenir TO guidesk_app;
--> statement-breakpoint
ALTER TABLE network_setting ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE network_setting FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY network_setting_system ON network_setting FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY network_setting_read ON network_setting FOR SELECT TO guidesk_app USING (true);
--> statement-breakpoint
CREATE POLICY network_setting_staff_update ON network_setting FOR UPDATE TO guidesk_app
  USING (app_is_staff()) WITH CHECK (app_is_staff());
--> statement-breakpoint
GRANT SELECT ON network_setting TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (ai_help_monthly_cap, updated_by, updated_at) ON network_setting TO guidesk_app;
--> statement-breakpoint
INSERT INTO network_setting (id, ai_help_monthly_cap) VALUES (1, 30);
--> statement-breakpoint
INSERT INTO zone (slug, name) VALUES ('la-fortuna', 'La Fortuna');
--> statement-breakpoint
ALTER TABLE ai_help_usage ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE ai_help_usage FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY ai_help_usage_system ON ai_help_usage FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY ai_help_usage_member ON ai_help_usage FOR ALL TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IS NOT NULL)
  WITH CHECK (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IS NOT NULL);
--> statement-breakpoint
GRANT SELECT, INSERT ON ai_help_usage TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (used) ON ai_help_usage TO guidesk_app;
--> statement-breakpoint
ALTER TABLE admin_action ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE admin_action FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY admin_action_system ON admin_action FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY admin_action_staff_insert ON admin_action FOR INSERT TO guidesk_app
  WITH CHECK (app_is_staff() AND staff_user_id = app_current_user_id());
--> statement-breakpoint
CREATE POLICY admin_action_staff_read ON admin_action FOR SELECT TO guidesk_app
  USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT, INSERT ON admin_action TO guidesk_app;
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON admin_action FROM guidesk_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION admin_action_reject_changes() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    RAISE EXCEPTION 'admin_action is append-only' USING ERRCODE = 'insufficient_privilege';
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION admin_action_reject_changes() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER admin_action_append_only
  BEFORE UPDATE OR DELETE ON admin_action
  FOR EACH ROW EXECUTE FUNCTION admin_action_reject_changes();
--> statement-breakpoint
CREATE TRIGGER admin_action_no_truncate
  BEFORE TRUNCATE ON admin_action
  FOR EACH STATEMENT EXECUTE FUNCTION admin_action_reject_changes();
