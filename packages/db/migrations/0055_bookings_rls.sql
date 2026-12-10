-- Row-level security, grants and triggers for spec 030 (data model, research D6, D8, D14).
--
-- * booking: created, listed and cancelled by the guest API's system handle after the stay-link
--   check. A business access reads and answers its own business's bookings under
--   app_current_business_id(), through the listed columns only. Staff read every booking.
-- * booking_event: written only by booking_log (SECURITY DEFINER); read like booking.
-- * code_validation.booking_id: a validation may point only to a booking of its own business
--   and code.
-- * Hosts, other businesses and anonymous callers have no policy, so they see no rows.
--
-- The actor of a move is never taken from the application for business moves: a statement run as
-- guidesk_app is the access in app.business_access_id. Statements on the system handle are the
-- guest when app.booking_actor is 'guest', and Guidesk ('system') otherwise. booking_guard decides
-- it once, with invoker rights, and stamps it in booking.moved_by; booking_log copies it. So a
-- SECURITY DEFINER function that moves a booking inside an app transaction is 'system' in both.
--
-- The guest's moves are the founder's R1 answer (2026-12-10): accept or reject a proposal, and
-- cancel before the time (packages/domain/src/bookings/transitions.ts).
--
-- Every function sets search_path = pg_catalog, public and qualifies its names (see 0042).
--> statement-breakpoint
ALTER TABLE booking ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE booking FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY booking_system ON booking FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY booking_business_read ON booking FOR SELECT TO guidesk_app
  USING (business_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL);
--> statement-breakpoint
CREATE POLICY booking_business_update ON booking FOR UPDATE TO guidesk_app
  USING (business_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL)
  WITH CHECK (
    business_id = app_current_business_id() AND (SELECT app_business_role()) IS NOT NULL
    AND app_business_writable(business_id)
  );
--> statement-breakpoint
CREATE POLICY booking_staff_read ON booking FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT ON booking TO guidesk_app;
--> statement-breakpoint
GRANT UPDATE (status, proposed_date, proposed_time, answer_by, over_at, answered_at, answered_by_access_id)
  ON booking TO guidesk_app;
--> statement-breakpoint
ALTER TABLE booking_event ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE booking_event FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY booking_event_system ON booking_event FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY booking_event_business_read ON booking_event FOR SELECT TO guidesk_app
  USING (
    (SELECT app_business_role()) IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM booking b
      WHERE b.id = booking_event.booking_id AND b.business_id = app_current_business_id()
    )
  );
--> statement-breakpoint
CREATE POLICY booking_event_staff_read ON booking_event FOR SELECT TO guidesk_app USING (app_is_staff());
--> statement-breakpoint
GRANT SELECT ON booking_event TO guidesk_app;
--> statement-breakpoint
-- The allowed moves (data model, research D6), and what a business move may change. Invoker
-- rights, so current_user tells the business (guidesk_app) from the system handle.
CREATE OR REPLACE FUNCTION booking_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_actor text := CASE
      WHEN current_user = 'guidesk_app' THEN 'access'
      WHEN current_setting('app.booking_actor', true) = 'guest' THEN 'guest'
      ELSE 'system'
    END;
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status <> 'pending' OR NEW.reason IS NOT NULL OR NEW.proposed_date IS NOT NULL
        OR NEW.answered_at IS NOT NULL OR NEW.purchase_id IS NOT NULL THEN
        RAISE EXCEPTION 'booking_not_new' USING ERRCODE = 'check_violation';
      END IF;
      NEW.moved_by := v_actor;
      RETURN NEW;
    END IF;
    IF v_actor = 'access' THEN
      IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
        RAISE EXCEPTION 'booking_no_move' USING ERRCODE = 'check_violation';
      END IF;
      IF NOT public.app_business_writable(NEW.business_id) THEN
        RAISE EXCEPTION 'business_not_writable' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status
      AND OLD.status || '>' || NEW.status || ':' || v_actor NOT IN (
        'pending>confirmed:access',
        'pending>proposed:access',
        'pending>declined:access',
        'pending>unconfirmed:system',
        'proposed>unconfirmed:system',
        'proposed>confirmed:guest',
        'pending>cancelled:guest',
        'proposed>cancelled:guest',
        'confirmed>cancelled:guest',
        'pending>cancelled:system',
        'proposed>cancelled:system',
        'confirmed>cancelled:system',
        'confirmed>no_show:access',
        'confirmed>came:system',
        'no_show>came:system',
        'came>confirmed:system',
        'came>no_show:system'
      ) THEN
      RAISE EXCEPTION 'booking_move_refused' USING ERRCODE = 'check_violation';
    END IF;
    -- A guest's cancel always reads as the guest's (R1); the guest API sets no other reason.
    IF v_actor = 'guest' AND NEW.status = 'cancelled' THEN
      NEW.reason := 'guest';
    END IF;
    IF v_actor = 'access' THEN
      -- The answer and its reason are stamped here, never taken from the request.
      NEW.reason := CASE WHEN NEW.status = 'declined' THEN 'no_space' ELSE OLD.reason END;
      IF OLD.status = 'pending' THEN
        NEW.answered_at := now();
        NEW.answered_by_access_id := public.app_current_business_access_id();
      ELSE
        NEW.answered_at := OLD.answered_at;
        NEW.answered_by_access_id := OLD.answered_by_access_id;
      END IF;
      -- Only a proposal sets a new date and deadlines (the API computes them from the hours).
      IF NEW.status <> 'proposed' THEN
        NEW.proposed_date := OLD.proposed_date;
        NEW.proposed_time := OLD.proposed_time;
        NEW.answer_by := OLD.answer_by;
        NEW.over_at := OLD.over_at;
      END IF;
    END IF;
    -- A proposal lives only while the booking is proposed (booking_proposal_matches): any move out
    -- of it, by any actor, clears the date and time. The proposal's own event keeps them.
    IF OLD.status = 'proposed' AND NEW.status IS DISTINCT FROM 'proposed' THEN
      NEW.proposed_date := NULL;
      NEW.proposed_time := NULL;
    END IF;
    -- booking_log's actor: this move's, or the last one's when the status stays.
    NEW.moved_by := CASE WHEN NEW.status IS DISTINCT FROM OLD.status THEN v_actor ELSE OLD.moved_by END;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION booking_guard() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER booking_guard
  BEFORE INSERT OR UPDATE ON booking
  FOR EACH ROW EXECUTE FUNCTION booking_guard();
--> statement-breakpoint
-- One event per creation and status move. SECURITY DEFINER, since nobody may insert events
-- directly; inside it current_user is always the owner, so the actor is the one booking_guard
-- stamped in moved_by.
CREATE OR REPLACE FUNCTION booking_log() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_actor text := NEW.moved_by;
  BEGIN
    IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
      RETURN NULL;
    END IF;
    INSERT INTO public.booking_event
      (booking_id, from_status, to_status, actor, access_id, reason, proposed_date, proposed_time)
    VALUES (
      NEW.id,
      CASE WHEN TG_OP = 'UPDATE' THEN OLD.status END,
      NEW.status,
      v_actor,
      CASE WHEN v_actor = 'access' THEN public.app_current_business_access_id() END,
      NEW.reason,
      NEW.proposed_date,
      NEW.proposed_time
    );
    RETURN NULL;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION booking_log() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER booking_log
  AFTER INSERT OR UPDATE OF status ON booking
  FOR EACH ROW EXECUTE FUNCTION booking_log();
--> statement-breakpoint
-- The code of a business's bookings, for the panel's booking page (P6): only the fields the
-- validation shows (029 research R3), only for bookings of app_current_business_id(), and nothing
-- about the guest, the stay or the house beyond the code's dates and time zone.
CREATE OR REPLACE FUNCTION provider_booking_codes(p_booking_ids uuid[])
  RETURNS TABLE (
    booking_id uuid, code text, revoked_at timestamptz, check_in_date date, checkout_date date,
    extended_until date, time_zone text
  )
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT b.id, c.code, c.revoked_at, s.check_in_date, s.checkout_date, c.extended_until,
      p.time_zone
    FROM public.booking b
    JOIN public.benefit_code c ON c.id = b.code_id
    JOIN public.stay s ON s.id = c.stay_id
    JOIN public.property p ON p.id = s.property_id
    WHERE b.id = ANY(p_booking_ids)
      AND b.business_id = public.app_current_business_id()
      AND public.app_business_role() IS NOT NULL
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION provider_booking_codes(uuid[]) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION provider_booking_codes(uuid[]) TO guidesk_app;
--> statement-breakpoint
-- A validation from a booking («Vinieron: registrar», research D8) names a booking of the same
-- business and code. Invoker rights: under the business's RLS another business's booking is not
-- found.
CREATE OR REPLACE FUNCTION code_validation_booking_check() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.booking_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.booking b
      WHERE b.id = NEW.booking_id
        AND b.business_id = NEW.business_id
        AND b.code_id = NEW.benefit_code_id
    ) THEN
      RAISE EXCEPTION 'booking_not_found' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION code_validation_booking_check() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER code_validation_booking_check
  BEFORE INSERT ON code_validation
  FOR EACH ROW EXECUTE FUNCTION code_validation_booking_check();
