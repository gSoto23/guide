ALTER TABLE "workspace" ADD COLUMN "pro_price_cents" integer;--> statement-breakpoint
ALTER TABLE "workspace" ADD COLUMN "business_price_cents" integer;--> statement-breakpoint
ALTER TABLE "workspace" ADD COLUMN "extra_property_plan" text;--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "plan" text DEFAULT 'free' NOT NULL;--> statement-breakpoint
CREATE INDEX "property_workspace_plan_idx" ON "property" USING btree ("workspace_id","plan") WHERE "property"."status" = 'active';--> statement-breakpoint
ALTER TABLE "workspace" ADD CONSTRAINT "workspace_pro_price_range" CHECK ("workspace"."pro_price_cents" IS NULL OR "workspace"."pro_price_cents" BETWEEN 0 AND 100000);--> statement-breakpoint
ALTER TABLE "workspace" ADD CONSTRAINT "workspace_business_price_range" CHECK ("workspace"."business_price_cents" IS NULL OR "workspace"."business_price_cents" BETWEEN 0 AND 100000);--> statement-breakpoint
ALTER TABLE "workspace" ADD CONSTRAINT "workspace_extra_property_plan_valid" CHECK ("workspace"."extra_property_plan" IS NULL OR "workspace"."extra_property_plan" IN ('pro', 'business'));--> statement-breakpoint
ALTER TABLE "property" ADD CONSTRAINT "property_plan_valid" CHECK ("property"."plan" IN ('free', 'pro', 'business'));--> statement-breakpoint
-- Spec 034a (research R2): every house takes its account's plan; demo accounts' houses are Pro.
UPDATE property p
   SET plan = CASE WHEN w.demo THEN 'pro' ELSE w.plan END
  FROM workspace w
 WHERE w.id = p.workspace_id AND (w.demo OR w.plan <> 'free');
--> statement-breakpoint
-- In a Free account with more than 2 active houses, the 2 oldest stay Free and the rest move to
-- Pro, so no account loses a house. Each such account gets one system entry in the admin log.
WITH ranked AS (
  SELECT p.id, p.workspace_id,
         row_number() OVER (PARTITION BY p.workspace_id ORDER BY p.created_at, p.id) AS n
    FROM property p
    JOIN workspace w ON w.id = p.workspace_id
   WHERE w.plan = 'free' AND NOT w.demo AND p.status = 'active'
), moved AS (
  UPDATE property p SET plan = 'pro'
    FROM ranked r
   WHERE r.id = p.id AND r.n > 2
  RETURNING p.id, p.workspace_id
)
INSERT INTO admin_action (staff_user_id, action, target_kind, target_id, before, after)
SELECT NULL, 'account.plan_changed', 'workspace', m.workspace_id::text,
       jsonb_build_object('plans', jsonb_object_agg(m.id::text, 'free')),
       jsonb_build_object('plans', jsonb_object_agg(m.id::text, 'pro'),
                          'note', 'Planes por propiedad (spec 034)')
  FROM moved m
 GROUP BY m.workspace_id;
--> statement-breakpoint
-- Accounts that could add houses beyond 2 keep doing so: Pro and Business accounts on their plan,
-- demo accounts and Free accounts with a custom house limit above 2 on Pro.
UPDATE workspace
   SET extra_property_plan = CASE WHEN plan = 'business' THEN 'business' ELSE 'pro' END
 WHERE plan IN ('pro', 'business') OR demo OR property_limit > 2;
--> statement-breakpoint
-- Spec 034a (research R4): a house's plan is staff's to change. A request (the application role)
-- creates a house only on Free or on the account's plan for extra houses, and never changes a
-- house's plan. A7 saves, imports, the demo seed and migrations run as the owner. Invoker rights,
-- so current_user is the caller's role.
CREATE OR REPLACE FUNCTION property_plan_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_extra text;
  BEGIN
    IF current_user <> 'guidesk_app' THEN
      RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' THEN
      IF NEW.plan IS DISTINCT FROM OLD.plan THEN
        RAISE EXCEPTION 'plan_not_writable' USING ERRCODE = 'insufficient_privilege';
      END IF;
      RETURN NEW;
    END IF;
    IF NEW.plan = 'free' THEN
      RETURN NEW;
    END IF;
    SELECT w.extra_property_plan INTO v_extra FROM public.workspace w WHERE w.id = NEW.workspace_id;
    IF v_extra IS DISTINCT FROM NEW.plan THEN
      RAISE EXCEPTION 'plan_not_writable' USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN NEW;
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER property_plan_guard BEFORE INSERT OR UPDATE OF plan ON property
  FOR EACH ROW EXECUTE FUNCTION property_plan_guard();
--> statement-breakpoint
-- Spec 034a (research R3): at most 2 active Free houses per account for every host request (the
-- application role), whatever the path; system code (imports, A7 saves) checks the same count
-- under the account's lock. Checked at commit under that lock, so two requests at once cannot
-- both take the last Free place. The role is tested when the row changes (the WHEN clause), as
-- the function runs with definer rights.
CREATE OR REPLACE FUNCTION property_free_limit() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_free integer;
  BEGIN
    -- NO KEY UPDATE: waits for another request's check, but not for the key-share lock a house
    -- insert holds on its account row, so two inserts at once cannot deadlock here.
    PERFORM 1 FROM public.workspace w WHERE w.id = NEW.workspace_id FOR NO KEY UPDATE;
    SELECT count(*) INTO v_free FROM public.property p
     WHERE p.workspace_id = NEW.workspace_id AND p.status = 'active' AND p.plan = 'free';
    IF v_free > 2 THEN
      RAISE EXCEPTION 'free_limit_reached' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
  END
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION property_free_limit() FROM PUBLIC;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER property_free_limit
  AFTER INSERT OR UPDATE OF plan, status ON property
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.status = 'active' AND NEW.plan = 'free' AND current_user = 'guidesk_app')
  EXECUTE FUNCTION property_free_limit();
--> statement-breakpoint
-- The account-level plan and the custom house and seat limits are gone (spec 034a FR-022).
ALTER TABLE "workspace" DROP CONSTRAINT "workspace_plan_valid";--> statement-breakpoint
ALTER TABLE "workspace" DROP CONSTRAINT "workspace_seat_limit_positive";--> statement-breakpoint
ALTER TABLE "workspace" DROP CONSTRAINT "workspace_property_limit_positive";--> statement-breakpoint
ALTER TABLE "workspace" DROP COLUMN "plan";--> statement-breakpoint
ALTER TABLE "workspace" DROP COLUMN "seat_limit";--> statement-breakpoint
ALTER TABLE "workspace" DROP COLUMN "property_limit";
