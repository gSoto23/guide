ALTER TABLE "payout" ADD COLUMN "details_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "business_statement" ADD CONSTRAINT "business_statement_zero_is_paid" CHECK ("business_statement"."total_crc" <> 0 OR "business_statement"."status" = 'paid');--> statement-breakpoint
-- Review S2 of PR #97: the bank list pays the payout details frozen at the export. A payout
-- frozen before this migration and still pending takes its workspace's details as they are now,
-- which is what the bank list paid until today. Paid and released payouts keep NULL.
UPDATE payout p SET details_changed_at = d.changed_at
FROM payout_details d
WHERE d.workspace_id = p.workspace_id AND p.status = 'pending' AND p.details_changed_at IS NULL;
--> statement-breakpoint
-- The frozen details stamp never changes, like the hint (0058's B3 guard).
CREATE OR REPLACE FUNCTION payout_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.batch_id <> OLD.batch_id OR NEW.amount_crc <> OLD.amount_crc
      OR NEW.details_hint <> OLD.details_hint OR NEW.created_at <> OLD.created_at
      OR NEW.details_changed_at IS DISTINCT FROM OLD.details_changed_at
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
-- Review NIT 11 of PR #97: a change of payout details and its security event commit together.
-- The application role cannot write the security log (0008), so this trigger does, from the
-- row's own `changed_by`; the method only, never the number, name or ID (SEC-16). A cleared
-- `changed_by` (a deleted account) is not a change.
CREATE OR REPLACE FUNCTION payout_details_changed_event() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    INSERT INTO public.security_event
      (type, outcome, actor_user_id, workspace_id, target_type, target_id, metadata)
    VALUES ('payout_details.changed', 'success', NEW.changed_by, NEW.workspace_id, 'workspace',
      NEW.workspace_id::text, jsonb_build_object('method', NEW.method, 'created', TG_OP = 'INSERT'));
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION payout_details_changed_event() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER payout_details_changed_event AFTER INSERT ON payout_details
  FOR EACH ROW EXECUTE FUNCTION payout_details_changed_event();
--> statement-breakpoint
CREATE TRIGGER payout_details_changed_event_update AFTER UPDATE ON payout_details
  FOR EACH ROW WHEN (OLD.changed_at IS DISTINCT FROM NEW.changed_at)
  EXECUTE FUNCTION payout_details_changed_event();
