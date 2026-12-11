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
