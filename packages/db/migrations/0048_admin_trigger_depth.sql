-- Spec 027 follow-up (auditor): 0047 let an update through when it only nulls
-- admin_action.staff_user_id or business_offer.created_by, for the foreign keys' ON DELETE SET
-- NULL when a staff account is purged. The foreign key action runs inside a referential trigger,
-- so these triggers fire at depth 2; a direct UPDATE by the table owner fires them at depth 1.
-- Requiring pg_trigger_depth() > 1 keeps that path for the foreign key action only.
CREATE OR REPLACE FUNCTION business_offer_reject_changes() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF TG_OP = 'DELETE' AND OLD.valid_from > clock_timestamp() THEN
      RETURN OLD;
    END IF;
    IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 THEN
      IF NEW.created_by IS NULL
         AND (to_jsonb(NEW) - 'created_by') = (to_jsonb(OLD) - 'created_by') THEN
        RETURN NEW;
      END IF;
    END IF;
    RAISE EXCEPTION 'business_offer versions are immutable; only a version that has not started can be deleted'
      USING ERRCODE = 'check_violation';
  END;
  $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION admin_action_reject_changes() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 THEN
      IF NEW.staff_user_id IS NULL
         AND (to_jsonb(NEW) - 'staff_user_id') = (to_jsonb(OLD) - 'staff_user_id') THEN
        RETURN NEW;
      END IF;
    END IF;
    RAISE EXCEPTION 'admin_action is append-only' USING ERRCODE = 'insufficient_privilege';
  END;
  $$;
