-- Spec 044 (2026-12-27). Additive for guide_session; benefit_code loses only what «Extender» used.
--
-- * guide_session.opened_by (FR-C05): the route that opened a device session (stay link,
--   reservation code or the TV's QR). Null for sessions opened before this migration: they count as
--   unknown and can't share the link until the guest opens their link again (no backfill). Guest
--   routes run as the owner connection, so the request role gets no new grant.
-- * benefit_code (FR-D05, follow-up 4 after #155): «Extender» went on 2026-12-27, so the request
--   role's UPDATE grant on extended_until and the owner/admin UPDATE policy have no user left; the
--   column and its data stay. benefit_code_guard keeps its other rules (identity never changes,
--   revocation is final) and drops the extension's range check.
ALTER TABLE "guide_session" ADD COLUMN "opened_by" text;--> statement-breakpoint
ALTER TABLE "guide_session" ADD CONSTRAINT "guide_session_opened_by_valid" CHECK ("guide_session"."opened_by" IS NULL OR "guide_session"."opened_by" IN ('stay_link', 'reservation', 'tv'));--> statement-breakpoint
REVOKE UPDATE (extended_until) ON benefit_code FROM guidesk_app;--> statement-breakpoint
DROP POLICY benefit_code_manage_update ON benefit_code;--> statement-breakpoint
CREATE OR REPLACE FUNCTION benefit_code_guard() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.id <> OLD.id OR NEW.workspace_id <> OLD.workspace_id OR NEW.stay_id <> OLD.stay_id
      OR NEW.zone_id IS DISTINCT FROM OLD.zone_id OR NEW.code <> OLD.code OR NEW.created_at <> OLD.created_at THEN
      RAISE EXCEPTION 'benefit_code identity is immutable' USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
      RAISE EXCEPTION 'benefit_code revocation is final' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
  $$;
