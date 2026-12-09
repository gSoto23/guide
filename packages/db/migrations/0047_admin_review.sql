CREATE INDEX "admin_action_staff_idx" ON "admin_action" USING btree ("staff_user_id") WHERE "admin_action"."staff_user_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "business_created_by_idx" ON "business" USING btree ("created_by") WHERE "business"."created_by" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "business_access_created_by_idx" ON "business_access" USING btree ("created_by") WHERE "business_access"."created_by" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "business_offer_created_by_idx" ON "business_offer" USING btree ("created_by") WHERE "business_offer"."created_by" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "network_image_created_by_idx" ON "network_image" USING btree ("created_by") WHERE "network_image"."created_by" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "souvenir_image_uq" ON "souvenir" USING btree ("image_id") WHERE "souvenir"."image_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "souvenir_created_by_idx" ON "souvenir" USING btree ("created_by") WHERE "souvenir"."created_by" IS NOT NULL;--> statement-breakpoint
-- Spec 027 review: deleting a staff account (purge_account) sets admin_action.staff_user_id and
-- business_offer.created_by to null through their foreign keys. Both tables reject updates, so
-- each trigger now lets through an update that only nulls that column. guidesk_app has no UPDATE
-- on either table, so only the foreign key action and the table owner can use this path.
-- Offer versions are compared with the statement's clock, not the transaction start, so a version
-- that started while the transaction ran can no longer be deleted.
CREATE OR REPLACE FUNCTION business_offer_reject_changes() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF TG_OP = 'DELETE' AND OLD.valid_from > clock_timestamp() THEN
      RETURN OLD;
    END IF;
    IF TG_OP = 'UPDATE' THEN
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
    IF TG_OP = 'UPDATE' THEN
      IF NEW.staff_user_id IS NULL
         AND (to_jsonb(NEW) - 'staff_user_id') = (to_jsonb(OLD) - 'staff_user_id') THEN
        RETURN NEW;
      END IF;
    END IF;
    RAISE EXCEPTION 'admin_action is append-only' USING ERRCODE = 'insufficient_privilege';
  END;
  $$;
