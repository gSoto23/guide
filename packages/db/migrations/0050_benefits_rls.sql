-- Row-level security, functions, triggers, seed and backfill for spec 028 (data model, research R1,
-- R3 to R7).
--
-- * zone and zone_district: workspace members read them too (a zone's name and distritos are not
--   private; the host's stay and property pages show the zone). Staff keep their 027 access.
-- * benefit_code: created and revoked only by benefit_code_ensure / benefit_code_revoke, which run
--   as the table owner from the triggers below. Members read their workspace's codes; owners and
--   admins may change extended_until only.
-- * points_entry: append-only; the balance never goes below zero. Written by the system (spec 029).
-- * missing_purchase_report: written by the guest API's system handle; staff read.
--
-- Every function sets search_path = pg_catalog, public and qualifies its names (see 0042).
--> statement-breakpoint
CREATE POLICY zone_member_read ON zone FOR SELECT TO guidesk_app
  USING (app_current_workspace_role() IS NOT NULL);
--> statement-breakpoint
ALTER TABLE zone_district ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE zone_district FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY zone_district_system ON zone_district FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY zone_district_read ON zone_district FOR SELECT TO guidesk_app
  USING (app_is_staff() OR app_current_workspace_role() IS NOT NULL);
--> statement-breakpoint
GRANT SELECT ON zone_district TO guidesk_app;
--> statement-breakpoint
ALTER TABLE benefit_code ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE benefit_code FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY benefit_code_system ON benefit_code FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY benefit_code_member_read ON benefit_code FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IS NOT NULL);
--> statement-breakpoint
CREATE POLICY benefit_code_manage_update ON benefit_code FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IN ('owner', 'admin'))
  WITH CHECK (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IN ('owner', 'admin'));
--> statement-breakpoint
CREATE POLICY benefit_code_staff_read ON benefit_code FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT ON benefit_code TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (extended_until) ON benefit_code TO guidesk_app;
--> statement-breakpoint
ALTER TABLE points_entry ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE points_entry FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY points_entry_system ON points_entry FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY points_entry_staff_read ON points_entry FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT ON points_entry TO guidesk_app;
--> statement-breakpoint
ALTER TABLE missing_purchase_report ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE missing_purchase_report FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY missing_purchase_report_system ON missing_purchase_report FOR ALL TO CURRENT_USER
  USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY missing_purchase_report_staff_read ON missing_purchase_report FOR SELECT TO guidesk_app
  USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT ON missing_purchase_report TO guidesk_app;
--> statement-breakpoint
-- 8 symbols from 23456789ABCDEFGHJKMNPQRSTVWXYZ by rejection sampling (research R5). The bytes come
-- from gen_random_uuid() (a strong random source); bytes 6 and 8 carry the UUID version and variant,
-- so only the other 14 are used. A byte below 240 (8 × 30) gives an unbiased symbol modulo 30.
CREATE OR REPLACE FUNCTION benefit_code_draw(prefix text) RETURNS text
  LANGUAGE plpgsql VOLATILE
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    alphabet constant text := '23456789ABCDEFGHJKMNPQRSTVWXYZ';
    bytes bytea;
    picked text := '';
    b integer;
  BEGIN
    IF prefix IS NULL OR prefix !~ '^[A-Z]{2,3}$' THEN
      RAISE EXCEPTION 'invalid zone prefix' USING ERRCODE = 'check_violation';
    END IF;
    WHILE length(picked) < 8 LOOP
      bytes := uuid_send(gen_random_uuid());
      FOR i IN 0..15 LOOP
        CONTINUE WHEN i = 6 OR i = 8;
        b := get_byte(bytes, i);
        IF b < 240 THEN
          picked := picked || substr(alphabet, (b % 30) + 1, 1);
          EXIT WHEN length(picked) = 8;
        END IF;
      END LOOP;
    END LOOP;
    RETURN prefix || '-' || substr(picked, 1, 4) || '-' || substr(picked, 5, 4);
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION benefit_code_draw(text) FROM PUBLIC;
--> statement-breakpoint
-- The zone a stay's code belongs to, or null when the stay does not qualify (spec 028 FR-001, FR-008):
-- active, not a possible block, not a duplicate, checkout today or later in the property's time zone,
-- and a Costa Rica property whose distrito is in a zone.
CREATE OR REPLACE FUNCTION benefit_code_qualifies(p_stay uuid) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT zd.zone_id
    FROM public.stay s
    JOIN public.property p ON p.id = s.property_id
    JOIN public.zone_district zd ON zd.district_code = p.district_code
    WHERE s.id = p_stay
      AND s.status = 'active'
      AND NOT s.may_be_block
      AND s.duplicate_of_id IS NULL
      AND p.country = 'CR'
      AND s.checkout_date >= (now() AT TIME ZONE coalesce(p.time_zone, 'America/Costa_Rica'))::date
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION benefit_code_qualifies(uuid) FROM PUBLIC;
--> statement-breakpoint
-- Creates the stay's live code when it qualifies and has none. ON CONFLICT DO NOTHING covers both a
-- concurrent ensure for the same stay (the partial unique index) and a drawn code that already
-- exists; only the second draws again.
CREATE OR REPLACE FUNCTION benefit_code_ensure(p_stay uuid) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_zone uuid;
    v_prefix text;
    v_workspace uuid;
    inserted integer;
  BEGIN
    IF EXISTS (SELECT 1 FROM public.benefit_code WHERE stay_id = p_stay AND revoked_at IS NULL) THEN
      RETURN;
    END IF;
    v_zone := public.benefit_code_qualifies(p_stay);
    IF v_zone IS NULL THEN
      RETURN;
    END IF;
    SELECT z.code_prefix INTO v_prefix FROM public.zone z WHERE z.id = v_zone;
    SELECT s.workspace_id INTO v_workspace FROM public.stay s WHERE s.id = p_stay;
    FOR attempt IN 1..5 LOOP
      INSERT INTO public.benefit_code (workspace_id, stay_id, zone_id, code)
        VALUES (v_workspace, p_stay, v_zone, public.benefit_code_draw(v_prefix))
        ON CONFLICT DO NOTHING;
      GET DIAGNOSTICS inserted = ROW_COUNT;
      IF inserted = 1
        OR EXISTS (SELECT 1 FROM public.benefit_code WHERE stay_id = p_stay AND revoked_at IS NULL) THEN
        RETURN;
      END IF;
    END LOOP;
    RAISE EXCEPTION 'benefit_code_draw kept colliding' USING ERRCODE = 'unique_violation';
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION benefit_code_ensure(uuid) FROM PUBLIC;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION benefit_code_revoke(p_stay uuid) RETURNS void
  LANGUAGE sql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    UPDATE public.benefit_code SET revoked_at = now() WHERE stay_id = p_stay AND revoked_at IS NULL
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION benefit_code_revoke(uuid) FROM PUBLIC;
--> statement-breakpoint
-- A code's identity never changes, revoked_at is set once, and an extension is a day from checkout
-- + 1 to checkout + 30 (research R3). A revoked code cannot be extended.
CREATE OR REPLACE FUNCTION benefit_code_guard() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_checkout date;
  BEGIN
    IF NEW.id <> OLD.id OR NEW.workspace_id <> OLD.workspace_id OR NEW.stay_id <> OLD.stay_id
      OR NEW.zone_id <> OLD.zone_id OR NEW.code <> OLD.code OR NEW.created_at <> OLD.created_at THEN
      RAISE EXCEPTION 'benefit_code identity is immutable' USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
      RAISE EXCEPTION 'benefit_code revocation is final' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.extended_until IS DISTINCT FROM OLD.extended_until THEN
      IF OLD.revoked_at IS NOT NULL THEN
        RAISE EXCEPTION 'code_revoked' USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.extended_until IS NOT NULL THEN
        SELECT s.checkout_date INTO v_checkout FROM public.stay s WHERE s.id = NEW.stay_id;
        IF NEW.extended_until <= v_checkout OR NEW.extended_until > v_checkout + 30 THEN
          RAISE EXCEPTION 'extension_out_of_range' USING ERRCODE = 'check_violation';
        END IF;
      END IF;
    END IF;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION benefit_code_guard() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER benefit_code_guard
  BEFORE UPDATE ON benefit_code
  FOR EACH ROW EXECUTE FUNCTION benefit_code_guard();
--> statement-breakpoint
-- Stays: revoke when a stay stops qualifying by status, block or duplicate; otherwise ensure (R4).
-- A stay whose checkout passes is not revoked: its code expires, and an extension may keep it.
CREATE OR REPLACE FUNCTION stay_benefit_code() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.status <> 'active' OR NEW.may_be_block OR NEW.duplicate_of_id IS NOT NULL THEN
      PERFORM public.benefit_code_revoke(NEW.id);
    ELSE
      PERFORM public.benefit_code_ensure(NEW.id);
    END IF;
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION stay_benefit_code() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER stay_benefit_code_insert
  AFTER INSERT ON stay
  FOR EACH ROW EXECUTE FUNCTION stay_benefit_code();
--> statement-breakpoint
CREATE TRIGGER stay_benefit_code_update
  AFTER UPDATE OF status, check_in_date, checkout_date, may_be_block, duplicate_of_id ON stay
  FOR EACH ROW
  WHEN (
    OLD.status IS DISTINCT FROM NEW.status
    OR OLD.check_in_date IS DISTINCT FROM NEW.check_in_date
    OR OLD.checkout_date IS DISTINCT FROM NEW.checkout_date
    OR OLD.may_be_block IS DISTINCT FROM NEW.may_be_block
    OR OLD.duplicate_of_id IS DISTINCT FROM NEW.duplicate_of_id
  )
  EXECUTE FUNCTION stay_benefit_code();
--> statement-breakpoint
-- Properties: a distrito set or changed gives current and future stays their codes. A zone change
-- revokes nothing (spec Edge Cases).
CREATE OR REPLACE FUNCTION property_benefit_codes() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    PERFORM public.benefit_code_ensure(s.id)
    FROM public.stay s
    WHERE s.property_id = NEW.id AND s.status = 'active' AND s.checkout_date >= current_date - 1;
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION property_benefit_codes() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER property_benefit_codes
  AFTER UPDATE OF district_code, country ON property
  FOR EACH ROW
  WHEN (OLD.district_code IS DISTINCT FROM NEW.district_code OR OLD.country IS DISTINCT FROM NEW.country)
  EXECUTE FUNCTION property_benefit_codes();
--> statement-breakpoint
-- A distrito added to a zone: its properties' current and future stays get codes.
CREATE OR REPLACE FUNCTION zone_district_benefit_codes() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    PERFORM public.benefit_code_ensure(s.id)
    FROM public.stay s
    JOIN public.property p ON p.id = s.property_id
    WHERE p.district_code = NEW.district_code
      AND s.status = 'active'
      AND s.checkout_date >= current_date - 1;
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION zone_district_benefit_codes() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER zone_district_benefit_codes
  AFTER INSERT ON zone_district
  FOR EACH ROW EXECUTE FUNCTION zone_district_benefit_codes();
--> statement-breakpoint
-- Points: the code row is locked, so two inserts for one code are checked one after the other.
CREATE OR REPLACE FUNCTION points_entry_balance() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_workspace uuid;
    v_balance bigint;
  BEGIN
    SELECT c.workspace_id INTO v_workspace FROM public.benefit_code c
      WHERE c.id = NEW.benefit_code_id FOR UPDATE;
    IF v_workspace IS NULL THEN
      RAISE EXCEPTION 'unknown benefit code' USING ERRCODE = 'foreign_key_violation';
    END IF;
    IF NEW.workspace_id <> v_workspace THEN
      RAISE EXCEPTION 'points_entry workspace must match its code' USING ERRCODE = 'check_violation';
    END IF;
    SELECT coalesce(sum(e.points), 0) INTO v_balance FROM public.points_entry e
      WHERE e.benefit_code_id = NEW.benefit_code_id;
    IF v_balance + NEW.points < 0 THEN
      RAISE EXCEPTION 'points_balance_negative' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION points_entry_balance() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER points_entry_balance
  BEFORE INSERT ON points_entry
  FOR EACH ROW EXECUTE FUNCTION points_entry_balance();
--> statement-breakpoint
-- Append-only, except the delete cascading from the code (a foreign key action runs inside a
-- trigger, so its depth is above 1; see 0048).
CREATE OR REPLACE FUNCTION points_entry_append_only() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN
      RETURN OLD;
    END IF;
    RAISE EXCEPTION 'points entries are append-only' USING ERRCODE = 'check_violation';
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION points_entry_append_only() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER points_entry_append_only
  BEFORE UPDATE OR DELETE ON points_entry
  FOR EACH ROW EXECUTE FUNCTION points_entry_append_only();
--> statement-breakpoint
-- La Fortuna's distritos (spec Assumptions; the founder's list). Adding one later is a data change.
INSERT INTO zone_district (district_code, zone_id)
SELECT d.code, z.id
FROM zone z
CROSS JOIN (VALUES ('21007')) AS d(code)
WHERE z.slug = 'la-fortuna'
ON CONFLICT (district_code) DO NOTHING;
--> statement-breakpoint
-- Backfill (FR-001): the function skips stays that do not qualify.
SELECT benefit_code_ensure(s.id) FROM stay s WHERE s.status = 'active';
