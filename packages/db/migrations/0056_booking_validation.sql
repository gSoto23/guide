ALTER TABLE "code_validation" DROP CONSTRAINT "code_validation_result_valid";--> statement-breakpoint
ALTER TABLE "code_validation" DROP CONSTRAINT "code_validation_offer_when_valid";--> statement-breakpoint
ALTER TABLE "code_validation" ADD CONSTRAINT "code_validation_result_valid" CHECK ("code_validation"."result" IN ('valid', 'expired', 'not_yet_valid', 'other_country', 'revoked', 'unknown', 'booking'));--> statement-breakpoint
ALTER TABLE "code_validation" ADD CONSTRAINT "code_validation_offer_when_valid" CHECK ("code_validation"."offer_id" IS NULL OR "code_validation"."result" IN ('valid', 'booking'));--> statement-breakpoint
-- Spec 030 R2 (research D8): a purchase may also follow a `booking` validation, which
-- «Vinieron: registrar» records within 24 hours of a confirmed booking's time after its code
-- ended, the one named exception to SEC-23. Two changes to 0052's purchase_guard: the result line,
-- and such a purchase's device time must also be less than 24 hours after the booking's time, so
-- the exception ends there whenever the validation was recorded. A redemption still needs a
-- `valid` validation.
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
      IF v_validation.result NOT IN ('valid', 'booking') OR v_validation.benefit_code_id IS NULL THEN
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
      IF v_validation.result = 'booking' AND NOT EXISTS (
        SELECT 1 FROM public.booking b
        WHERE b.id = v_validation.booking_id
          AND NEW.device_time < b.over_at + interval '24 hours'
      ) THEN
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
