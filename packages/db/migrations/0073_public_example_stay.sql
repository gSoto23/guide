-- Spec 039 (design D5 and the auditor's review of 2026-12-22): the stage's public example stay,
-- whose link the public home opens. Additive; no data is changed.
--
-- * stay.public_example: at most one per stage (partial unique index), only on an active stay
--   added by hand (check).
-- * Only the owner connection (the seed) sets it. The request role keeps its table grants on stay
--   (0017) and can read the column, but a trigger refuses it an INSERT with `true` and an UPDATE
--   that changes the column, like 0066's plan guard.
ALTER TABLE "stay" ADD COLUMN "public_example" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "stay_one_public_example" ON "stay" USING btree ("public_example") WHERE "stay"."public_example";--> statement-breakpoint
ALTER TABLE "stay" ADD CONSTRAINT "stay_public_example_manual" CHECK (NOT "stay"."public_example" OR ("stay"."source" = 'manual' AND "stay"."status" = 'active'));--> statement-breakpoint
-- Invoker rights, so current_user is the caller's role: the seed and migrations run as the owner.
CREATE OR REPLACE FUNCTION stay_public_example_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF current_user <> 'guidesk_app' THEN
      RETURN NEW;
    END IF;
    IF TG_OP = 'INSERT' AND NEW.public_example THEN
      RAISE EXCEPTION 'public_example_not_writable' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.public_example IS DISTINCT FROM OLD.public_example THEN
      RAISE EXCEPTION 'public_example_not_writable' USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN NEW;
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER stay_public_example_guard BEFORE INSERT OR UPDATE OF public_example ON stay
  FOR EACH ROW EXECUTE FUNCTION stay_public_example_guard();
