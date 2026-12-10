-- Row-level security, functions and triggers for spec 029, the provider panel (data model,
-- research R1 to R8, R10, R14).
--
-- * A business access is a second kind of tenant. Provider routes carry :businessId; the request
--   transaction sets app.business_id, app.business_access_id and app.business_role from
--   app_business_access(), which matches the caller's verified email to a not-removed access.
--   Policies call app_business_role() again, so a forged setting reads nothing.
-- * Business accesses read their own business, its offers, souvenirs and images, and every zone's
--   name; they write validations, invoice photos, purchases and redemptions of their business while
--   it is in the network (active or warned).
-- * Purchases and redemptions take their code, workspace and offer from the validation in BEFORE
--   triggers; the ledger moves only in the SECURITY DEFINER AFTER triggers.
-- * Purchases, validations and redemptions keep the code's text; their links to the code and the
--   workspace are SET NULL, so the property and workspace purges never fail on them.
-- * audit_warning: written by these functions and the API's system handle; staff read it.
--
-- Every function sets search_path = pg_catalog, public and qualifies its names (see 0042).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_current_user_email() RETURNS text
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT lower(u.email) FROM public."user" u
    WHERE u.id = public.app_current_user_id() AND u.email_verified
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_current_user_email() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_current_user_email() TO guidesk_app;
--> statement-breakpoint
-- The caller's access at one business, or no row: the only way the request settings are chosen.
CREATE OR REPLACE FUNCTION app_business_access(p_business_id uuid)
  RETURNS TABLE (access_id uuid, role text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT a.id, a.role FROM public.business_access a
    WHERE a.business_id = p_business_id
      AND a.status <> 'removed'
      AND a.email = public.app_current_user_email()
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_business_access(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_business_access(uuid) TO guidesk_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_current_business_id() RETURNS uuid
  LANGUAGE sql STABLE
  SET search_path = pg_catalog, public
  AS $$ SELECT nullif(current_setting('app.business_id', true), '')::uuid $$;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_current_business_id() TO guidesk_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_current_business_access_id() RETURNS uuid
  LANGUAGE sql STABLE
  SET search_path = pg_catalog, public
  AS $$ SELECT nullif(current_setting('app.business_access_id', true), '')::uuid $$;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_current_business_access_id() TO guidesk_app;
--> statement-breakpoint
-- The role when the settings match a not-removed access of the caller, else null. Policies wrap it
-- in a scalar subquery so it runs once per statement.
CREATE OR REPLACE FUNCTION app_business_role() RETURNS text
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT a.role FROM public.business_access a
    WHERE a.id = public.app_current_business_access_id()
      AND a.business_id = public.app_current_business_id()
      AND a.status <> 'removed'
      AND a.email = public.app_current_user_email()
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_business_role() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_business_role() TO guidesk_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_business_writable(p_business_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT coalesce((SELECT b.status IN ('active', 'warned') FROM public.business b WHERE b.id = p_business_id), false)
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_business_writable(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_business_writable(uuid) TO guidesk_app;
--> statement-breakpoint
-- What a business access reads of the network (027 tables keep their staff policies).
CREATE POLICY business_provider_read ON business FOR SELECT TO guidesk_app
  USING (id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL);
--> statement-breakpoint
CREATE POLICY business_offer_provider_read ON business_offer FOR SELECT TO guidesk_app
  USING (business_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL);
--> statement-breakpoint
CREATE POLICY souvenir_provider_read ON souvenir FOR SELECT TO guidesk_app
  USING (shop_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL);
--> statement-breakpoint
-- The business's photos and its souvenirs' photos (souvenir images have no business_id).
CREATE POLICY network_image_provider_read ON network_image FOR SELECT TO guidesk_app
  USING (
    (SELECT app_business_role()) IS NOT NULL
    AND (business_id = app_current_business_id()
      OR id IN (SELECT s.image_id FROM souvenir s WHERE s.shop_id = app_current_business_id()))
  );
--> statement-breakpoint
CREATE POLICY zone_provider_read ON zone FOR SELECT TO guidesk_app
  USING ((SELECT app_business_role()) IS NOT NULL);
--> statement-breakpoint
-- Accesses are never deleted: validations, purchases and redemptions name them (FR-039).
REVOKE DELETE ON business_access FROM guidesk_app;
--> statement-breakpoint
GRANT UPDATE (status, removed_at) ON business_access TO guidesk_app;
--> statement-breakpoint
-- Staff reopening a removed access make it new (FR-003): no old activation, visit or welcome, so
-- the next sign-in activates it and shows the welcome again. Only these functions set the dates.
CREATE OR REPLACE FUNCTION business_access_reopen() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
BEGIN
  IF OLD.status = 'removed' AND NEW.status = 'pending' THEN
    NEW.activated_at := NULL;
    NEW.last_seen_at := NULL;
    NEW.welcomed_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER business_access_reopen BEFORE UPDATE OF status ON business_access
  FOR EACH ROW EXECUTE FUNCTION business_access_reopen();
--> statement-breakpoint
-- The caller's accesses for /v1/provider/me (FR-003, FR-004): turns pending ones active, stamps
-- last_seen_at at most hourly, and says which were activated now (an auth event, SEC-16).
CREATE OR REPLACE FUNCTION app_provider_touch()
  RETURNS TABLE (
    access_id uuid, business_id uuid, business_name text, category text, zone_name text,
    country text, role text, business_status text, welcomed boolean, activated boolean
  )
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_email text := public.app_current_user_email();
    v_activated uuid[];
  BEGIN
    IF v_email IS NULL THEN
      RETURN;
    END IF;
    WITH changed AS (
      UPDATE public.business_access a
        SET status = 'active', activated_at = now(), last_seen_at = now(), updated_at = now()
        WHERE a.email = v_email AND a.status = 'pending'
        RETURNING a.id
    )
    SELECT coalesce(array_agg(c.id), '{}') INTO v_activated FROM changed c;
    UPDATE public.business_access a
      SET last_seen_at = now()
      WHERE a.email = v_email AND a.status = 'active'
        AND (a.last_seen_at IS NULL OR a.last_seen_at < now() - interval '1 hour');
    RETURN QUERY
      SELECT a.id, b.id, b.name, b.category, z.name, b.country::text, a.role, b.status,
        a.welcomed_at IS NOT NULL, a.id = ANY (v_activated)
      FROM public.business_access a
      JOIN public.business b ON b.id = a.business_id
      LEFT JOIN public.zone z ON z.id = b.zone_id
      WHERE a.email = v_email AND a.status = 'active'
      ORDER BY b.name, b.id;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_provider_touch() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_provider_touch() TO guidesk_app;
--> statement-breakpoint
-- /v1/me: whether the caller has a not-removed access anywhere, for «Panel de comercio» in «Mi
-- cuenta» and the start redirect (FR-003). It says nothing about which business.
CREATE OR REPLACE FUNCTION app_has_provider_access() RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT EXISTS (
      SELECT 1 FROM public.business_access a
      WHERE a.email = public.app_current_user_email() AND a.status <> 'removed'
    )
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_has_provider_access() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_has_provider_access() TO guidesk_app;
--> statement-breakpoint
-- «Empezar a validar»: the welcome shows once per access (FR-004).
CREATE OR REPLACE FUNCTION app_provider_welcome() RETURNS void
  LANGUAGE sql VOLATILE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    UPDATE public.business_access a
      SET welcomed_at = coalesce(a.welcomed_at, now())
      WHERE a.id = public.app_current_business_access_id()
        AND public.app_business_role() IS NOT NULL
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_provider_welcome() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_provider_welcome() TO guidesk_app;
--> statement-breakpoint
-- The validation's only read across tenants (SEC-28, research R3): what a result needs about one
-- code, and nothing about the guest, the house or its links. Only a business access may call it.
CREATE OR REPLACE FUNCTION provider_code_lookup(p_code text)
  RETURNS TABLE (
    benefit_code_id uuid, workspace_id uuid, code text, revoked_at timestamptz,
    check_in_date date, checkout_date date, extended_until date, time_zone text,
    country text, zone_name text, balance integer
  )
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT c.id, c.workspace_id, c.code, c.revoked_at, s.check_in_date, s.checkout_date,
      c.extended_until, p.time_zone, p.country::text, z.name,
      (SELECT coalesce(sum(e.points), 0)::integer FROM public.points_entry e WHERE e.benefit_code_id = c.id)
    FROM public.benefit_code c
    JOIN public.stay s ON s.id = c.stay_id
    JOIN public.property p ON p.id = s.property_id
    LEFT JOIN public.zone z ON z.id = c.zone_id
    WHERE c.code = p_code AND public.app_business_role() IS NOT NULL
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION provider_code_lookup(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION provider_code_lookup(text) TO guidesk_app;
--> statement-breakpoint
ALTER TABLE code_validation ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE code_validation FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY code_validation_system ON code_validation FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY code_validation_business_read ON code_validation FOR SELECT TO guidesk_app
  USING (business_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL);
--> statement-breakpoint
CREATE POLICY code_validation_business_insert ON code_validation FOR INSERT TO guidesk_app
  WITH CHECK (
    business_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL
    AND business_access_id = app_current_business_access_id() AND app_business_writable(business_id)
  );
--> statement-breakpoint
CREATE POLICY code_validation_staff_read ON code_validation FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT, INSERT ON code_validation TO guidesk_app;
--> statement-breakpoint
ALTER TABLE invoice_photo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE invoice_photo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY invoice_photo_system ON invoice_photo FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY invoice_photo_business_read ON invoice_photo FOR SELECT TO guidesk_app
  USING (business_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL);
--> statement-breakpoint
CREATE POLICY invoice_photo_business_insert ON invoice_photo FOR INSERT TO guidesk_app
  WITH CHECK (
    business_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL
    AND business_access_id = app_current_business_access_id() AND app_business_writable(business_id)
    AND status = 'uploading'
  );
--> statement-breakpoint
CREATE POLICY invoice_photo_staff_read ON invoice_photo FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT, INSERT ON invoice_photo TO guidesk_app;
--> statement-breakpoint
ALTER TABLE purchase ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE purchase FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY purchase_system ON purchase FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY purchase_business_read ON purchase FOR SELECT TO guidesk_app
  USING (business_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL);
--> statement-breakpoint
CREATE POLICY purchase_business_insert ON purchase FOR INSERT TO guidesk_app
  WITH CHECK (
    business_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL
    AND registered_by = app_current_business_access_id() AND app_business_writable(business_id)
  );
--> statement-breakpoint
-- Corrections (FR-020): the access that registered it or a Dueño; the window is in the trigger.
CREATE POLICY purchase_business_update ON purchase FOR UPDATE TO guidesk_app
  USING (
    (SELECT app_business_role()) IS NOT NULL
    AND business_id = app_current_business_id()
    AND ((SELECT app_business_role()) = 'owner' OR registered_by = app_current_business_access_id())
  )
  WITH CHECK (
    (SELECT app_business_role()) IS NOT NULL
    AND business_id = app_current_business_id()
    AND ((SELECT app_business_role()) = 'owner' OR registered_by = app_current_business_access_id())
    AND app_business_writable(business_id)
  );
--> statement-breakpoint
CREATE POLICY purchase_staff_read ON purchase FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT, INSERT ON purchase TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (total_crc, invoice_photo_id, corrected_at, cancelled_at) ON purchase TO guidesk_app;
--> statement-breakpoint
ALTER TABLE redemption ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE redemption FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY redemption_system ON redemption FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY redemption_business_read ON redemption FOR SELECT TO guidesk_app
  USING (business_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL);
--> statement-breakpoint
CREATE POLICY redemption_business_insert ON redemption FOR INSERT TO guidesk_app
  WITH CHECK (
    business_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL
    AND business_access_id = app_current_business_access_id() AND app_business_writable(business_id)
  );
--> statement-breakpoint
CREATE POLICY redemption_staff_read ON redemption FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT, INSERT ON redemption TO guidesk_app;
--> statement-breakpoint
ALTER TABLE redemption_item ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE redemption_item FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY redemption_item_system ON redemption_item FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY redemption_item_business_read ON redemption_item FOR SELECT TO guidesk_app
  USING (EXISTS (SELECT 1 FROM redemption r WHERE r.id = redemption_id));
--> statement-breakpoint
CREATE POLICY redemption_item_business_insert ON redemption_item FOR INSERT TO guidesk_app
  WITH CHECK (EXISTS (
    SELECT 1 FROM redemption r
    WHERE r.id = redemption_id AND r.business_id = app_current_business_id()
      AND r.business_access_id = app_current_business_access_id()
  ));
--> statement-breakpoint
GRANT SELECT, INSERT ON redemption_item TO guidesk_app;
--> statement-breakpoint
ALTER TABLE audit_warning ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE audit_warning FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY audit_warning_system ON audit_warning FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY audit_warning_staff_read ON audit_warning FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT ON audit_warning TO guidesk_app;
--> statement-breakpoint
-- A purchase takes its code, workspace and offer from its validation and checks the photo and the
-- windows (FR-015, FR-018, FR-020; SEC-23). Invoker rights: under the business's RLS a validation
-- or photo of another business is simply not found. Updates by the application role are
-- corrections; the owner role (the retention job, a purge's SET NULL) passes.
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
      IF v_validation.result <> 'valid' OR v_validation.benefit_code_id IS NULL THEN
        RAISE EXCEPTION 'validation_not_valid' USING ERRCODE = 'check_violation';
      END IF;
      IF v_validation.offer_id IS NULL THEN
        RAISE EXCEPTION 'no_offer' USING ERRCODE = 'check_violation';
      END IF;
      NEW.received_at := now();
      IF NEW.device_time > NEW.received_at + interval '5 minutes' THEN
        NEW.device_time := NEW.received_at + interval '5 minutes';
      END IF;
      IF NEW.device_time >= v_validation.created_at + interval '24 hours' THEN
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
REVOKE ALL ON FUNCTION purchase_guard() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER purchase_guard
  BEFORE INSERT OR UPDATE ON purchase
  FOR EACH ROW EXECUTE FUNCTION purchase_guard();
--> statement-breakpoint
-- The ledger follows each purchase (FR-019, FR-020; research R6): +floor(total / 1000) when it is
-- registered, the difference on a correction, and what it still holds back on a cancellation. A
-- debit larger than the balance takes the balance and records the shortfall for staff.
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
      IF NEW.device_time < v_validated_at OR NEW.device_time = NEW.received_at + interval '5 minutes' THEN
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
REVOKE ALL ON FUNCTION purchase_points() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER purchase_points
  AFTER INSERT OR UPDATE ON purchase
  FOR EACH ROW EXECUTE FUNCTION purchase_points();
--> statement-breakpoint
-- A redemption follows a valid validation of the same shop within 24 hours (FR-030), once.
CREATE OR REPLACE FUNCTION redemption_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_validation public.code_validation%ROWTYPE;
  BEGIN
    SELECT * INTO v_validation FROM public.code_validation v WHERE v.id = NEW.validation_id;
    IF NOT FOUND OR v_validation.business_id <> NEW.business_id THEN
      RAISE EXCEPTION 'validation_not_found' USING ERRCODE = 'check_violation';
    END IF;
    IF v_validation.result <> 'valid' OR v_validation.benefit_code_id IS NULL THEN
      RAISE EXCEPTION 'validation_not_valid' USING ERRCODE = 'check_violation';
    END IF;
    IF now() >= v_validation.created_at + interval '24 hours' THEN
      RAISE EXCEPTION 'validation_expired' USING ERRCODE = 'check_violation';
    END IF;
    NEW.benefit_code_id := v_validation.benefit_code_id;
    NEW.workspace_id := v_validation.workspace_id;
    NEW.code := v_validation.code;
    NEW.created_at := now();
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION redemption_guard() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER redemption_guard
  BEFORE INSERT ON redemption
  FOR EACH ROW EXECUTE FUNCTION redemption_guard();
--> statement-breakpoint
-- The debit (FR-031). The 028 balance trigger locks the code and refuses a negative balance, so of
-- two redemptions at once the second fails with points_balance_negative (SC-007).
CREATE OR REPLACE FUNCTION redemption_points() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    INSERT INTO public.points_entry (workspace_id, benefit_code_id, points, source, redemption_id)
      VALUES (NEW.workspace_id, NEW.benefit_code_id, -NEW.points, 'redemption', NEW.id);
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION redemption_points() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER redemption_points
  AFTER INSERT ON redemption
  FOR EACH ROW EXECUTE FUNCTION redemption_points();
--> statement-breakpoint
-- Items copy the souvenir's name, points and cost; the souvenir is the shop's and active.
CREATE OR REPLACE FUNCTION redemption_item_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_shop uuid;
    v_souvenir public.souvenir%ROWTYPE;
  BEGIN
    SELECT r.business_id INTO v_shop FROM public.redemption r WHERE r.id = NEW.redemption_id;
    SELECT * INTO v_souvenir FROM public.souvenir s WHERE s.id = NEW.souvenir_id;
    IF NOT FOUND OR v_shop IS NULL OR v_souvenir.shop_id <> v_shop OR NOT v_souvenir.active THEN
      RAISE EXCEPTION 'souvenir_unavailable' USING ERRCODE = 'check_violation';
    END IF;
    NEW.name := v_souvenir.name;
    NEW.points := v_souvenir.points;
    NEW.cost_crc := v_souvenir.cost_crc;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION redemption_item_guard() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER redemption_item_guard
  BEFORE INSERT ON redemption_item
  FOR EACH ROW EXECUTE FUNCTION redemption_item_guard();
--> statement-breakpoint
-- At commit, a redemption's points and cost are the sums of its items, and it has at least one.
CREATE OR REPLACE FUNCTION redemption_totals() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_points bigint;
    v_cost bigint;
  BEGIN
    SELECT sum(i.points), sum(i.cost_crc) INTO v_points, v_cost
      FROM public.redemption_item i WHERE i.redemption_id = NEW.id;
    IF v_points IS NULL OR v_points <> NEW.points OR v_cost <> NEW.cost_crc THEN
      RAISE EXCEPTION 'redemption_totals_mismatch' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION redemption_totals() FROM PUBLIC;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER redemption_totals
  AFTER INSERT ON redemption
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION redemption_totals();
--> statement-breakpoint
-- Validations, photos, redemptions, items and warnings are never changed by the application role;
-- the photo's status belongs to the worker.
CREATE OR REPLACE FUNCTION provider_rows_immutable() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF current_user = 'guidesk_app' THEN
      RAISE EXCEPTION '% rows are immutable', TG_TABLE_NAME USING ERRCODE = 'check_violation';
    END IF;
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION provider_rows_immutable() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER code_validation_immutable BEFORE UPDATE OR DELETE ON code_validation
  FOR EACH ROW EXECUTE FUNCTION provider_rows_immutable();
--> statement-breakpoint
CREATE TRIGGER redemption_immutable BEFORE UPDATE OR DELETE ON redemption
  FOR EACH ROW EXECUTE FUNCTION provider_rows_immutable();
--> statement-breakpoint
CREATE TRIGGER redemption_item_immutable BEFORE UPDATE OR DELETE ON redemption_item
  FOR EACH ROW EXECUTE FUNCTION provider_rows_immutable();
