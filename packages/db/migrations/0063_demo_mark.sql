ALTER TABLE "business" DROP CONSTRAINT "business_booking_enabled";--> statement-breakpoint
ALTER TABLE "benefit_code" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "business" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "zone" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "code_validation" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "purchase" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "business_statement" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "host_earning" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "payout" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "payout_batch" ADD COLUMN "demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "business" ADD CONSTRAINT "business_demo_no_whatsapp" CHECK (NOT "business"."demo" OR "business"."booking_whatsapp" IS NULL);--> statement-breakpoint
ALTER TABLE "business" ADD CONSTRAINT "business_booking_enabled" CHECK (NOT "business"."booking_enabled" OR "business"."demo" OR "business"."booking_whatsapp" IS NOT NULL);--> statement-breakpoint
-- Spec 031b (D1, research R1): rows the demo command makes carry a demo mark. Each child copies
-- its mark from its parent at insert, so the seed can't forget it, and nobody changes it after:
-- earnings and payouts keep it when a purged workspace's id goes null.
CREATE OR REPLACE FUNCTION demo_mark_fixed() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.demo IS DISTINCT FROM OLD.demo THEN
      RAISE EXCEPTION 'demo_mark_fixed' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION demo_mark_fixed() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER zone_demo_fixed BEFORE UPDATE OF demo ON zone
  FOR EACH ROW EXECUTE FUNCTION demo_mark_fixed();
--> statement-breakpoint
CREATE TRIGGER business_demo_fixed BEFORE UPDATE OF demo ON business
  FOR EACH ROW EXECUTE FUNCTION demo_mark_fixed();
--> statement-breakpoint
CREATE TRIGGER benefit_code_demo_fixed BEFORE UPDATE OF demo ON benefit_code
  FOR EACH ROW EXECUTE FUNCTION demo_mark_fixed();
--> statement-breakpoint
CREATE TRIGGER code_validation_demo_fixed BEFORE UPDATE OF demo ON code_validation
  FOR EACH ROW EXECUTE FUNCTION demo_mark_fixed();
--> statement-breakpoint
CREATE TRIGGER purchase_demo_fixed BEFORE UPDATE OF demo ON purchase
  FOR EACH ROW EXECUTE FUNCTION demo_mark_fixed();
--> statement-breakpoint
CREATE TRIGGER booking_demo_fixed BEFORE UPDATE OF demo ON booking
  FOR EACH ROW EXECUTE FUNCTION demo_mark_fixed();
--> statement-breakpoint
CREATE TRIGGER business_statement_demo_fixed BEFORE UPDATE OF demo ON business_statement
  FOR EACH ROW EXECUTE FUNCTION demo_mark_fixed();
--> statement-breakpoint
CREATE TRIGGER host_earning_demo_fixed BEFORE UPDATE OF demo ON host_earning
  FOR EACH ROW EXECUTE FUNCTION demo_mark_fixed();
--> statement-breakpoint
CREATE TRIGGER payout_batch_demo_fixed BEFORE UPDATE OF demo ON payout_batch
  FOR EACH ROW EXECUTE FUNCTION demo_mark_fixed();
--> statement-breakpoint
CREATE TRIGGER payout_demo_fixed BEFORE UPDATE OF demo ON payout
  FOR EACH ROW EXECUTE FUNCTION demo_mark_fixed();
--> statement-breakpoint
-- The business's mark, for validations, purchases, bookings and statements.
CREATE OR REPLACE FUNCTION demo_mark_from_business() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    NEW.demo := coalesce((SELECT b.demo FROM public.business b WHERE b.id = NEW.business_id), false);
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION demo_mark_from_business() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER code_validation_demo_mark BEFORE INSERT ON code_validation
  FOR EACH ROW EXECUTE FUNCTION demo_mark_from_business();
--> statement-breakpoint
CREATE TRIGGER purchase_demo_mark BEFORE INSERT ON purchase
  FOR EACH ROW EXECUTE FUNCTION demo_mark_from_business();
--> statement-breakpoint
CREATE TRIGGER booking_demo_mark BEFORE INSERT ON booking
  FOR EACH ROW EXECUTE FUNCTION demo_mark_from_business();
--> statement-breakpoint
CREATE TRIGGER business_statement_demo_mark BEFORE INSERT ON business_statement
  FOR EACH ROW EXECUTE FUNCTION demo_mark_from_business();
--> statement-breakpoint
-- A code takes its workspace's mark; an earning its purchase's.
CREATE OR REPLACE FUNCTION demo_mark_from_workspace() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    NEW.demo := coalesce((SELECT w.demo FROM public.workspace w WHERE w.id = NEW.workspace_id), false);
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION demo_mark_from_workspace() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER benefit_code_demo_mark BEFORE INSERT ON benefit_code
  FOR EACH ROW EXECUTE FUNCTION demo_mark_from_workspace();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION demo_mark_from_purchase() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    NEW.demo := coalesce((SELECT p.demo FROM public.purchase p WHERE p.id = NEW.purchase_id), false);
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION demo_mark_from_purchase() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER host_earning_demo_mark BEFORE INSERT ON host_earning
  FOR EACH ROW EXECUTE FUNCTION demo_mark_from_purchase();
--> statement-breakpoint
-- FR-004: a code validates only at a business of its own kind. The lookup below finds no code of
-- the other kind, so the panel answers as for an unknown code; this keeps a valid validation, and
-- so a purchase, from ever crossing the two.
CREATE OR REPLACE FUNCTION code_validation_same_kind() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.benefit_code_id IS NOT NULL AND NEW.result IN ('valid', 'booking') AND EXISTS (
      SELECT 1 FROM public.benefit_code c
      WHERE c.id = NEW.benefit_code_id AND c.demo IS DISTINCT FROM NEW.demo
    ) THEN
      RAISE EXCEPTION 'demo_kind_mismatch' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION code_validation_same_kind() FROM PUBLIC;
--> statement-breakpoint
-- Named after code_validation_demo_mark, so it runs after the mark is copied (same timing fires
-- in name order).
CREATE TRIGGER code_validation_same_kind BEFORE INSERT ON code_validation
  FOR EACH ROW EXECUTE FUNCTION code_validation_same_kind();
--> statement-breakpoint
-- Research R2: zones match places of the same kind, so a demo zone never captures a real house or
-- business, and a real zone never a demo one, wherever the demo zone sits.
CREATE OR REPLACE FUNCTION zone_for_point(p_lat double precision, p_lng double precision, p_demo boolean)
  RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT z.id
    FROM public.zone z
    WHERE p_lat IS NOT NULL AND p_lng IS NOT NULL AND z.demo = p_demo
      AND public.geo_distance_m(p_lat, p_lng, z.center_latitude, z.center_longitude)
        <= z.radius_km * 1000
    ORDER BY public.geo_distance_m(p_lat, p_lng, z.center_latitude, z.center_longitude), z.code_prefix
    LIMIT 1
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION zone_for_point(double precision, double precision, boolean) FROM PUBLIC;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION located_zone() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_demo boolean;
  BEGIN
    IF TG_TABLE_NAME = 'business' THEN
      v_demo := NEW.demo;
    ELSE
      SELECT w.demo INTO v_demo FROM public.workspace w WHERE w.id = NEW.workspace_id;
    END IF;
    NEW.zone_id := public.zone_for_point(NEW.latitude, NEW.longitude, coalesce(v_demo, false));
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION zone_circle_changed() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    c record;
    d_lat double precision;
    d_lng double precision;
  BEGIN
    IF TG_OP = 'DELETE' THEN c := OLD; ELSE c := NEW; END IF;
    d_lat := c.radius_km / 110.0;
    d_lng := c.radius_km / (110.0 * greatest(cos(radians(c.center_latitude)), 0.01));
    UPDATE public.property p SET zone_id = public.zone_for_point(p.latitude, p.longitude, w.demo)
    FROM public.workspace w
    WHERE w.id = p.workspace_id AND w.demo = c.demo
      AND p.zone_id IS DISTINCT FROM public.zone_for_point(p.latitude, p.longitude, w.demo)
      AND (
        p.zone_id = c.id
        OR (p.latitude BETWEEN c.center_latitude - d_lat AND c.center_latitude + d_lat
          AND p.longitude BETWEEN c.center_longitude - d_lng AND c.center_longitude + d_lng)
      );
    UPDATE public.business b SET zone_id = public.zone_for_point(b.latitude, b.longitude, b.demo)
    WHERE b.demo = c.demo
      AND b.zone_id IS DISTINCT FROM public.zone_for_point(b.latitude, b.longitude, b.demo)
      AND (
        b.zone_id = c.id
        OR (b.latitude BETWEEN c.center_latitude - d_lat AND c.center_latitude + d_lat
          AND b.longitude BETWEEN c.center_longitude - d_lng AND c.center_longitude + d_lng)
      );
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
-- FR-004: the validation's read across tenants finds only codes of the calling business's kind,
-- so a real business never learns that a demo code exists, nor a demo business a real one.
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
      AND c.demo = coalesce(
        (SELECT b.demo FROM public.business b WHERE b.id = public.app_current_business_id()), false)
  $$;
--> statement-breakpoint
DROP FUNCTION zone_for_point(double precision, double precision);
--> statement-breakpoint
-- A purge deletes a workspace, its codes and their bookings in one statement. The cascades first
-- set a validation's workspace and code to null; Postgres then rechecks the booking key of that
-- row, which this transaction already changed, before the booking's own SET NULL has run, and the
-- purge fails (spec 031b US3 scenario 7, for any workspace with a booking tied to a validation).
-- Checked at commit instead, when the booking key is null too.
ALTER TABLE "code_validation" ALTER CONSTRAINT "code_validation_booking_id_booking_id_fk" DEFERRABLE INITIALLY DEFERRED;
