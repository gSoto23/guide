-- Spec 039 FR-003, FR-006 (founder's QA round, 2026-12-21): no demo mode, so one network. The demo
-- marks of 0037 and 0063 go: their triggers, the functions behind them, the kind check on a code's
-- validation, the columns, and the check that kept a demo business without a WhatsApp number.
-- Production never made demo rows; on staging the columns are the removed feature's synthetic data.
-- The zone and code-lookup functions are 0050's and 0052's again, with no kind.
DROP TRIGGER zone_demo_fixed ON zone;
--> statement-breakpoint
DROP TRIGGER business_demo_fixed ON business;
--> statement-breakpoint
DROP TRIGGER benefit_code_demo_fixed ON benefit_code;
--> statement-breakpoint
DROP TRIGGER code_validation_demo_fixed ON code_validation;
--> statement-breakpoint
DROP TRIGGER purchase_demo_fixed ON purchase;
--> statement-breakpoint
DROP TRIGGER booking_demo_fixed ON booking;
--> statement-breakpoint
DROP TRIGGER business_statement_demo_fixed ON business_statement;
--> statement-breakpoint
DROP TRIGGER host_earning_demo_fixed ON host_earning;
--> statement-breakpoint
DROP TRIGGER payout_batch_demo_fixed ON payout_batch;
--> statement-breakpoint
DROP TRIGGER payout_demo_fixed ON payout;
--> statement-breakpoint
DROP TRIGGER code_validation_demo_mark ON code_validation;
--> statement-breakpoint
DROP TRIGGER purchase_demo_mark ON purchase;
--> statement-breakpoint
DROP TRIGGER booking_demo_mark ON booking;
--> statement-breakpoint
DROP TRIGGER business_statement_demo_mark ON business_statement;
--> statement-breakpoint
DROP TRIGGER benefit_code_demo_mark ON benefit_code;
--> statement-breakpoint
DROP TRIGGER host_earning_demo_mark ON host_earning;
--> statement-breakpoint
DROP TRIGGER code_validation_same_kind ON code_validation;
--> statement-breakpoint
DROP FUNCTION demo_mark_fixed();
--> statement-breakpoint
DROP FUNCTION demo_mark_from_business();
--> statement-breakpoint
DROP FUNCTION demo_mark_from_workspace();
--> statement-breakpoint
DROP FUNCTION demo_mark_from_purchase();
--> statement-breakpoint
DROP FUNCTION code_validation_same_kind();
--> statement-breakpoint
-- A point takes the nearest zone whatever made it (research R2).
CREATE OR REPLACE FUNCTION zone_for_point(p_lat double precision, p_lng double precision)
  RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT z.id
    FROM public.zone z
    WHERE p_lat IS NOT NULL AND p_lng IS NOT NULL
      AND public.geo_distance_m(p_lat, p_lng, z.center_latitude, z.center_longitude)
        <= z.radius_km * 1000
    ORDER BY public.geo_distance_m(p_lat, p_lng, z.center_latitude, z.center_longitude), z.code_prefix
    LIMIT 1
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION zone_for_point(double precision, double precision) FROM PUBLIC;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION located_zone() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    NEW.zone_id := public.zone_for_point(NEW.latitude, NEW.longitude);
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
    UPDATE public.property p SET zone_id = public.zone_for_point(p.latitude, p.longitude)
    WHERE p.zone_id IS DISTINCT FROM public.zone_for_point(p.latitude, p.longitude)
      AND (
        p.zone_id = c.id
        OR (p.latitude BETWEEN c.center_latitude - d_lat AND c.center_latitude + d_lat
          AND p.longitude BETWEEN c.center_longitude - d_lng AND c.center_longitude + d_lng)
      );
    UPDATE public.business b SET zone_id = public.zone_for_point(b.latitude, b.longitude)
    WHERE b.zone_id IS DISTINCT FROM public.zone_for_point(b.latitude, b.longitude)
      AND (
        b.zone_id = c.id
        OR (b.latitude BETWEEN c.center_latitude - d_lat AND c.center_latitude + d_lat
          AND b.longitude BETWEEN c.center_longitude - d_lng AND c.center_longitude + d_lng)
      );
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
-- FR-003: a business finds any code its role may validate; the dates and offers decide the rest.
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
DROP FUNCTION zone_for_point(double precision, double precision, boolean);
--> statement-breakpoint
ALTER TABLE "business" DROP CONSTRAINT "business_demo_no_whatsapp";
--> statement-breakpoint
ALTER TABLE "business" DROP CONSTRAINT "business_booking_enabled";
--> statement-breakpoint
ALTER TABLE "benefit_code" DROP COLUMN "demo";
--> statement-breakpoint
ALTER TABLE "booking" DROP COLUMN "demo";
--> statement-breakpoint
ALTER TABLE "workspace" DROP COLUMN "demo";
--> statement-breakpoint
ALTER TABLE "business" DROP COLUMN "demo";
--> statement-breakpoint
ALTER TABLE "zone" DROP COLUMN "demo";
--> statement-breakpoint
ALTER TABLE "code_validation" DROP COLUMN "demo";
--> statement-breakpoint
ALTER TABLE "purchase" DROP COLUMN "demo";
--> statement-breakpoint
ALTER TABLE "business_statement" DROP COLUMN "demo";
--> statement-breakpoint
ALTER TABLE "host_earning" DROP COLUMN "demo";
--> statement-breakpoint
ALTER TABLE "payout" DROP COLUMN "demo";
--> statement-breakpoint
ALTER TABLE "payout_batch" DROP COLUMN "demo";
--> statement-breakpoint
-- FR-003: every house and business takes the zone its pin gives now, as 0050 first set them, so a
-- former demo place and a real one at the same pin share a zone.
UPDATE property SET zone_id = zone_for_point(latitude, longitude)
  WHERE zone_id IS DISTINCT FROM zone_for_point(latitude, longitude);
--> statement-breakpoint
UPDATE business SET zone_id = zone_for_point(latitude, longitude)
  WHERE zone_id IS DISTINCT FROM zone_for_point(latitude, longitude);
--> statement-breakpoint
-- FR-006: a business with bookings on needs a number again; the demo's had none, so they stop.
UPDATE business SET booking_enabled = false WHERE booking_enabled AND booking_whatsapp IS NULL;
--> statement-breakpoint
ALTER TABLE "business" ADD CONSTRAINT "business_booking_enabled" CHECK (NOT "business"."booking_enabled" OR "business"."booking_whatsapp" IS NOT NULL);
