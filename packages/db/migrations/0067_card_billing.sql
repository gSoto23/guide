CREATE TABLE "card_save" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "card_save_provider_valid" CHECK ("card_save"."provider" IN ('simulated', 'tilopay')),
	CONSTRAINT "card_save_status_valid" CHECK ("card_save"."status" IN ('open', 'saved', 'failed')),
	CONSTRAINT "card_save_finished" CHECK (("card_save"."status" = 'open') = ("card_save"."finished_at" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "plan_card" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"token_ciphertext" "bytea",
	"data_key_id" uuid,
	"brand" text NOT NULL,
	"last4" char(4) NOT NULL,
	"expires_month" char(7),
	"added_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	"removed_reason" text,
	CONSTRAINT "plan_card_provider_valid" CHECK ("plan_card"."provider" IN ('simulated', 'tilopay')),
	CONSTRAINT "plan_card_brand_length" CHECK (char_length("plan_card"."brand") BETWEEN 1 AND 20),
	CONSTRAINT "plan_card_last4_digits" CHECK ("plan_card"."last4" ~ '^[0-9]{4}$'),
	CONSTRAINT "plan_card_expires_month_valid" CHECK ("plan_card"."expires_month" IS NULL OR "plan_card"."expires_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "plan_card_token_with_key" CHECK (("plan_card"."token_ciphertext" IS NULL) = ("plan_card"."data_key_id" IS NULL)),
	CONSTRAINT "plan_card_on_file_has_token" CHECK ("plan_card"."removed_at" IS NOT NULL OR "plan_card"."token_ciphertext" IS NOT NULL),
	CONSTRAINT "plan_card_removed_reason" CHECK (("plan_card"."removed_at" IS NULL) = ("plan_card"."removed_reason" IS NULL)
        AND ("plan_card"."removed_reason" IS NULL OR "plan_card"."removed_reason" IN ('replaced', 'removed', 'ownership', 'deleted')))
);
--> statement-breakpoint
CREATE TABLE "plan_charge" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid,
	"month" char(7) NOT NULL,
	"currency" char(3) NOT NULL,
	"total_cents" integer NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"first_attempt_on" date,
	"next_attempt_on" date,
	"failed_on" date,
	"resolved_on" date,
	"paid_at" timestamp with time zone,
	"receipt_reference" text,
	"card_brand" text,
	"card_last4" char(4),
	"waived_by" text,
	"waived_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_charge_month_valid" CHECK ("plan_charge"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "plan_charge_currency_valid" CHECK ("plan_charge"."currency" = 'USD'),
	CONSTRAINT "plan_charge_total_positive" CHECK ("plan_charge"."total_cents" > 0),
	CONSTRAINT "plan_charge_status_valid" CHECK ("plan_charge"."status" IN ('scheduled', 'sent', 'declined', 'failed', 'paid', 'waived')),
	CONSTRAINT "plan_charge_next_attempt" CHECK ("plan_charge"."status" NOT IN ('scheduled', 'declined') OR "plan_charge"."next_attempt_on" IS NOT NULL),
	CONSTRAINT "plan_charge_failed_day" CHECK ("plan_charge"."status" <> 'failed' OR "plan_charge"."failed_on" IS NOT NULL),
	CONSTRAINT "plan_charge_paid_fields" CHECK (("plan_charge"."status" = 'paid') = ("plan_charge"."paid_at" IS NOT NULL)
        AND ("plan_charge"."status" = 'paid') = ("plan_charge"."receipt_reference" IS NOT NULL)),
	CONSTRAINT "plan_charge_resolved_day" CHECK (("plan_charge"."status" IN ('paid', 'waived')) = ("plan_charge"."resolved_on" IS NOT NULL)),
	CONSTRAINT "plan_charge_waived_note" CHECK (("plan_charge"."status" = 'waived') = ("plan_charge"."waived_note" IS NOT NULL)
        AND ("plan_charge"."waived_note" IS NULL OR char_length("plan_charge"."waived_note") BETWEEN 1 AND 200))
);
--> statement-breakpoint
CREATE TABLE "plan_charge_attempt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"charge_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"cause" text NOT NULL,
	"order_number" text,
	"card_id" uuid,
	"result" text,
	"decline_code" text,
	"gateway_reference" text,
	"previous_status" text NOT NULL,
	"previous_next_on" date,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"checked_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	CONSTRAINT "plan_charge_attempt_number_positive" CHECK ("plan_charge_attempt"."number" > 0),
	CONSTRAINT "plan_charge_attempt_cause_valid" CHECK ("plan_charge_attempt"."cause" IN ('scheduled', 'retry', 'new_card', 'staff')),
	CONSTRAINT "plan_charge_attempt_result_valid" CHECK ("plan_charge_attempt"."result" IS NULL OR "plan_charge_attempt"."result" IN ('paid', 'declined', 'no_card')),
	CONSTRAINT "plan_charge_attempt_previous_valid" CHECK ("plan_charge_attempt"."previous_status" IN ('scheduled', 'sent', 'declined', 'failed', 'paid', 'waived')),
	CONSTRAINT "plan_charge_attempt_order" CHECK ("plan_charge_attempt"."order_number" IS NOT NULL OR "plan_charge_attempt"."result" IS NOT DISTINCT FROM 'no_card'),
	CONSTRAINT "plan_charge_attempt_confirmed" CHECK (("plan_charge_attempt"."result" IS NULL) = ("plan_charge_attempt"."confirmed_at" IS NULL)),
	CONSTRAINT "plan_charge_attempt_decline_code" CHECK ("plan_charge_attempt"."decline_code" IS NULL OR char_length("plan_charge_attempt"."decline_code") <= 20)
);
--> statement-breakpoint
CREATE TABLE "plan_charge_line" (
	"charge_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"property_name" text NOT NULL,
	"plan" text NOT NULL,
	"price_cents" integer NOT NULL,
	"days" integer NOT NULL,
	"amount_cents" integer NOT NULL,
	CONSTRAINT "plan_charge_line_charge_id_property_id_plan_price_cents_pk" PRIMARY KEY("charge_id","property_id","plan","price_cents"),
	CONSTRAINT "plan_charge_line_plan_valid" CHECK ("plan_charge_line"."plan" IN ('free', 'pro', 'business')),
	CONSTRAINT "plan_charge_line_days_range" CHECK ("plan_charge_line"."days" BETWEEN 1 AND 31),
	CONSTRAINT "plan_charge_line_amounts" CHECK ("plan_charge_line"."price_cents" >= 0 AND "plan_charge_line"."amount_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "property_plan_change" (
	"property_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"day" date NOT NULL,
	"plan" text NOT NULL,
	"active_after" boolean NOT NULL,
	CONSTRAINT "property_plan_change_property_id_day_pk" PRIMARY KEY("property_id","day"),
	CONSTRAINT "property_plan_change_plan_valid" CHECK ("property_plan_change"."plan" IN ('free', 'pro', 'business'))
);
--> statement-breakpoint
CREATE TABLE "simulated_gateway_order" (
	"order_number" text PRIMARY KEY NOT NULL,
	"amount_cents" integer NOT NULL,
	"currency" char(3) NOT NULL,
	"outcome" text NOT NULL,
	"answers_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "simulated_gateway_order_outcome" CHECK ("simulated_gateway_order"."outcome" IN ('paid', 'declined'))
);
--> statement-breakpoint
CREATE TABLE "workspace_price_change" (
	"workspace_id" uuid NOT NULL,
	"effective_on" date NOT NULL,
	"pro_cents" integer,
	"business_cents" integer,
	CONSTRAINT "workspace_price_change_workspace_id_effective_on_pk" PRIMARY KEY("workspace_id","effective_on")
);
--> statement-breakpoint
ALTER TABLE "workspace" ADD COLUMN "billing_notice_month" char(7);--> statement-breakpoint
ALTER TABLE "network_setting" ADD COLUMN "billing_first_month" char(7);--> statement-breakpoint
ALTER TABLE "network_setting" ADD COLUMN "billing_set_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "card_save" ADD CONSTRAINT "card_save_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_save" ADD CONSTRAINT "card_save_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_card" ADD CONSTRAINT "plan_card_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_card" ADD CONSTRAINT "plan_card_data_key_id_workspace_data_key_id_fk" FOREIGN KEY ("data_key_id") REFERENCES "public"."workspace_data_key"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_card" ADD CONSTRAINT "plan_card_added_by_user_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_charge" ADD CONSTRAINT "plan_charge_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_charge" ADD CONSTRAINT "plan_charge_waived_by_user_id_fk" FOREIGN KEY ("waived_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_charge_attempt" ADD CONSTRAINT "plan_charge_attempt_charge_id_plan_charge_id_fk" FOREIGN KEY ("charge_id") REFERENCES "public"."plan_charge"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_charge_attempt" ADD CONSTRAINT "plan_charge_attempt_card_id_plan_card_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."plan_card"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_charge_line" ADD CONSTRAINT "plan_charge_line_charge_id_plan_charge_id_fk" FOREIGN KEY ("charge_id") REFERENCES "public"."plan_charge"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_plan_change" ADD CONSTRAINT "property_plan_change_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_price_change" ADD CONSTRAINT "workspace_price_change_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "card_save_workspace_idx" ON "card_save" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "card_save_user_idx" ON "card_save" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "card_save_created_idx" ON "card_save" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_card_on_file_uq" ON "plan_card" USING btree ("workspace_id") WHERE "plan_card"."removed_at" IS NULL;--> statement-breakpoint
CREATE INDEX "plan_card_to_delete_idx" ON "plan_card" USING btree ("workspace_id") WHERE "plan_card"."removed_at" IS NOT NULL AND "plan_card"."token_ciphertext" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "plan_card_data_key_idx" ON "plan_card" USING btree ("data_key_id");--> statement-breakpoint
CREATE INDEX "plan_card_added_by_idx" ON "plan_card" USING btree ("added_by") WHERE "plan_card"."added_by" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "plan_charge_workspace_month_uq" ON "plan_charge" USING btree ("workspace_id","month");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_charge_receipt_uq" ON "plan_charge" USING btree ("receipt_reference");--> statement-breakpoint
CREATE INDEX "plan_charge_due_idx" ON "plan_charge" USING btree ("status","next_attempt_on") WHERE "plan_charge"."status" IN ('scheduled', 'sent', 'declined');--> statement-breakpoint
CREATE INDEX "plan_charge_failed_idx" ON "plan_charge" USING btree ("workspace_id") WHERE "plan_charge"."failed_on" IS NOT NULL AND "plan_charge"."resolved_on" IS NULL;--> statement-breakpoint
CREATE INDEX "plan_charge_waived_by_idx" ON "plan_charge" USING btree ("waived_by") WHERE "plan_charge"."waived_by" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "plan_charge_attempt_number_uq" ON "plan_charge_attempt" USING btree ("charge_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_charge_attempt_order_uq" ON "plan_charge_attempt" USING btree ("order_number");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_charge_attempt_waiting_uq" ON "plan_charge_attempt" USING btree ("charge_id") WHERE "plan_charge_attempt"."result" IS NULL;--> statement-breakpoint
CREATE INDEX "plan_charge_attempt_card_idx" ON "plan_charge_attempt" USING btree ("card_id") WHERE "plan_charge_attempt"."card_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "property_plan_change_workspace_idx" ON "property_plan_change" USING btree ("workspace_id","day");--> statement-breakpoint
CREATE INDEX "simulated_gateway_order_created_idx" ON "simulated_gateway_order" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "network_setting" ADD CONSTRAINT "network_setting_billing_month" CHECK (("network_setting"."billing_first_month" IS NULL OR "network_setting"."billing_first_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
        AND ("network_setting"."billing_first_month" IS NULL OR "network_setting"."billing_set_at" IS NOT NULL));--> statement-breakpoint
-- Spec 034b: who may read what. The application role only reads, and never the card's token, its key
-- or staff's note: the API writes with the system connection after its guards, and the worker runs as
-- system (research R12). Owners and admins read their account's rows; agents read none.
ALTER TABLE plan_card ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE plan_card FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY plan_card_system ON plan_card FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
ALTER TABLE card_save ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE card_save FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY card_save_system ON card_save FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
ALTER TABLE property_plan_change ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE property_plan_change FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY property_plan_change_system ON property_plan_change FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
ALTER TABLE workspace_price_change ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE workspace_price_change FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY workspace_price_change_system ON workspace_price_change FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
ALTER TABLE plan_charge ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE plan_charge FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY plan_charge_system ON plan_charge FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
ALTER TABLE plan_charge_line ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE plan_charge_line FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY plan_charge_line_system ON plan_charge_line FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
ALTER TABLE plan_charge_attempt ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE plan_charge_attempt FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY plan_charge_attempt_system ON plan_charge_attempt FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
ALTER TABLE simulated_gateway_order ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE simulated_gateway_order FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY simulated_gateway_order_system ON simulated_gateway_order FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY plan_card_managers_read ON plan_card FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IN ('owner', 'admin'));
--> statement-breakpoint
CREATE POLICY property_plan_change_managers_read ON property_plan_change FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IN ('owner', 'admin'));
--> statement-breakpoint
CREATE POLICY workspace_price_change_managers_read ON workspace_price_change FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IN ('owner', 'admin'));
--> statement-breakpoint
CREATE POLICY plan_charge_managers_read ON plan_charge FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND app_current_workspace_role() IN ('owner', 'admin'));
--> statement-breakpoint
CREATE POLICY plan_charge_line_managers_read ON plan_charge_line FOR SELECT TO guidesk_app
  USING (EXISTS (
    SELECT 1 FROM plan_charge c
    WHERE c.id = charge_id AND c.workspace_id = app_current_workspace_id()
      AND app_current_workspace_role() IN ('owner', 'admin')
  ));
--> statement-breakpoint
CREATE POLICY plan_charge_attempt_managers_read ON plan_charge_attempt FOR SELECT TO guidesk_app
  USING (EXISTS (
    SELECT 1 FROM plan_charge c
    WHERE c.id = charge_id AND c.workspace_id = app_current_workspace_id()
      AND app_current_workspace_role() IN ('owner', 'admin')
  ));
--> statement-breakpoint
GRANT SELECT (id, workspace_id, provider, brand, last4, expires_month, created_at, removed_at, removed_reason) ON plan_card TO guidesk_app;
--> statement-breakpoint
GRANT SELECT ON property_plan_change, workspace_price_change, plan_charge_line TO guidesk_app;
--> statement-breakpoint
GRANT SELECT (id, workspace_id, month, currency, total_cents, status, first_attempt_on, next_attempt_on, failed_on, resolved_on, paid_at, receipt_reference, card_brand, card_last4, created_at) ON plan_charge TO guidesk_app;
--> statement-breakpoint
GRANT SELECT (id, charge_id, number, cause, result, sent_at, confirmed_at) ON plan_charge_attempt TO guidesk_app;
--> statement-breakpoint
-- Staff set when charging starts; the staff-only policy of 0046 decides who.
GRANT UPDATE (billing_first_month, billing_set_at) ON network_setting TO guidesk_app;
--> statement-breakpoint
-- The days each house spends on each plan (research R5): one row per house and Costa Rica day on
-- which it was created, changed plan, or stopped or started being active. The last change of a day
-- wins, so the row holds the plan at the end of that day.
CREATE OR REPLACE FUNCTION property_plan_change_record() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.status <> 'active' AND (TG_OP = 'INSERT' OR OLD.status <> 'active') THEN
      RETURN NULL;
    END IF;
    -- A house of an account waiting for deletion is not billed; its days start again on restore.
    INSERT INTO public.property_plan_change (property_id, workspace_id, day, plan, active_after)
    SELECT NEW.id, NEW.workspace_id, (now() AT TIME ZONE 'America/Costa_Rica')::date, NEW.plan,
           NEW.status = 'active'
      FROM public.workspace w
     WHERE w.id = NEW.workspace_id AND w.status = 'active'
    ON CONFLICT (property_id, day)
      DO UPDATE SET plan = EXCLUDED.plan, active_after = EXCLUDED.active_after;
    RETURN NULL;
  END
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION property_plan_change_record() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER property_plan_change_created AFTER INSERT ON property
  FOR EACH ROW EXECUTE FUNCTION property_plan_change_record();
--> statement-breakpoint
CREATE TRIGGER property_plan_change_updated AFTER UPDATE OF plan, status ON property
  FOR EACH ROW WHEN (OLD.plan IS DISTINCT FROM NEW.plan OR OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION property_plan_change_record();
--> statement-breakpoint
-- Deleting an account ends its houses' days; restoring it starts them again.
CREATE OR REPLACE FUNCTION workspace_plan_change_record() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    INSERT INTO public.property_plan_change (property_id, workspace_id, day, plan, active_after)
    SELECT p.id, p.workspace_id, (now() AT TIME ZONE 'America/Costa_Rica')::date, p.plan,
           NEW.status = 'active'
      FROM public.property p
     WHERE p.workspace_id = NEW.id AND p.status = 'active'
    ON CONFLICT (property_id, day)
      DO UPDATE SET plan = EXCLUDED.plan, active_after = EXCLUDED.active_after;
    RETURN NULL;
  END
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION workspace_plan_change_record() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER workspace_plan_change AFTER UPDATE OF status ON workspace
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION workspace_plan_change_record();
--> statement-breakpoint
-- Volume prices count from the day after the change; the ones an account is created with, at once.
CREATE OR REPLACE FUNCTION workspace_price_change_record() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    INSERT INTO public.workspace_price_change (workspace_id, effective_on, pro_cents, business_cents)
    VALUES (NEW.id,
            (now() AT TIME ZONE 'America/Costa_Rica')::date + CASE WHEN TG_OP = 'INSERT' THEN 0 ELSE 1 END,
            NEW.pro_price_cents, NEW.business_price_cents)
    ON CONFLICT (workspace_id, effective_on)
      DO UPDATE SET pro_cents = EXCLUDED.pro_cents, business_cents = EXCLUDED.business_cents;
    RETURN NULL;
  END
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION workspace_price_change_record() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER workspace_price_change_created AFTER INSERT ON workspace
  FOR EACH ROW WHEN (NEW.pro_price_cents IS NOT NULL OR NEW.business_price_cents IS NOT NULL)
  EXECUTE FUNCTION workspace_price_change_record();
--> statement-breakpoint
CREATE TRIGGER workspace_price_change_updated
  AFTER UPDATE OF pro_price_cents, business_price_cents ON workspace
  FOR EACH ROW WHEN (OLD.pro_price_cents IS DISTINCT FROM NEW.pro_price_cents
    OR OLD.business_price_cents IS DISTINCT FROM NEW.business_price_cents)
  EXECUTE FUNCTION workspace_price_change_record();
--> statement-breakpoint
-- Days and prices before this migration were not recorded: every active house starts today.
INSERT INTO property_plan_change (property_id, workspace_id, day, plan, active_after)
SELECT p.id, p.workspace_id, (now() AT TIME ZONE 'America/Costa_Rica')::date, p.plan, true
  FROM property p
  JOIN workspace w ON w.id = p.workspace_id
 WHERE p.status = 'active' AND w.status = 'active';
--> statement-breakpoint
INSERT INTO workspace_price_change (workspace_id, effective_on, pro_cents, business_cents)
SELECT w.id, (now() AT TIME ZONE 'America/Costa_Rica')::date, w.pro_price_cents, w.business_price_cents
  FROM workspace w
 WHERE w.pro_price_cents IS NOT NULL OR w.business_price_cents IS NOT NULL;
--> statement-breakpoint
-- The former owner's card goes with the ownership, whatever path moved it (B5).
CREATE OR REPLACE FUNCTION plan_card_owner_changed() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    UPDATE public.plan_card c SET removed_at = now(), removed_reason = 'ownership'
     WHERE c.workspace_id = NEW.workspace_id AND c.removed_at IS NULL;
    IF FOUND THEN
      INSERT INTO public.security_event (type, outcome, workspace_id, target_type, target_id, metadata)
      VALUES ('billing.card_removed', 'success', NEW.workspace_id, 'workspace',
        NEW.workspace_id::text, jsonb_build_object('reason', 'ownership'));
    END IF;
    RETURN NULL;
  END
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION plan_card_owner_changed() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER plan_card_owner_added AFTER INSERT ON membership
  FOR EACH ROW WHEN (NEW.role = 'owner') EXECUTE FUNCTION plan_card_owner_changed();
--> statement-breakpoint
CREATE TRIGGER plan_card_owner_changed AFTER UPDATE OF role, user_id ON membership
  FOR EACH ROW WHEN (NEW.role = 'owner'
    AND (OLD.role IS DISTINCT FROM NEW.role OR OLD.user_id IS DISTINCT FROM NEW.user_id))
  EXECUTE FUNCTION plan_card_owner_changed();
--> statement-breakpoint
-- A charge's month and amount never change, and a paid or waived month is closed for good (FR-016).
CREATE OR REPLACE FUNCTION plan_charge_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.month <> OLD.month OR NEW.currency <> OLD.currency OR NEW.total_cents <> OLD.total_cents
      OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id AND NEW.workspace_id IS NOT NULL
      OR OLD.status IN ('paid', 'waived') AND (NEW.status <> OLD.status
        OR NEW.receipt_reference IS DISTINCT FROM OLD.receipt_reference
        OR NEW.paid_at IS DISTINCT FROM OLD.paid_at
        OR NEW.waived_note IS DISTINCT FROM OLD.waived_note) THEN
      RAISE EXCEPTION 'plan charge % is %', OLD.id, OLD.status USING ERRCODE = 'check_violation';
    END IF;
    -- The account was purged: its charges stay, without its houses' names (data model, retention).
    IF OLD.workspace_id IS NOT NULL AND NEW.workspace_id IS NULL THEN
      UPDATE public.plan_charge_line l SET property_name = '' WHERE l.charge_id = NEW.id;
    END IF;
    RETURN NEW;
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER plan_charge_guard BEFORE UPDATE ON plan_charge
  FOR EACH ROW EXECUTE FUNCTION plan_charge_guard();
--> statement-breakpoint
-- An attempt's order number never changes, and its result is written once; only a payment the
-- gateway confirms late changes it.
CREATE OR REPLACE FUNCTION plan_charge_attempt_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF NEW.charge_id <> OLD.charge_id OR NEW.number <> OLD.number OR NEW.cause <> OLD.cause
      OR NEW.order_number IS DISTINCT FROM OLD.order_number
      OR OLD.result IS NOT NULL AND NEW.result IS DISTINCT FROM OLD.result
        AND NOT (OLD.result IN ('declined', 'no_card') AND NEW.result = 'paid') THEN
      RAISE EXCEPTION 'plan charge attempt % is closed', OLD.id USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER plan_charge_attempt_guard BEFORE UPDATE ON plan_charge_attempt
  FOR EACH ROW EXECUTE FUNCTION plan_charge_attempt_guard();
--> statement-breakpoint
-- The owner changes a house's plan (FR-007 to FR-010, research R9): the role, the card and the Free
-- limit are checked under the account's lock. Returns the plan the house had. Raises GD403 (not the
-- owner), GD404 (no active house), GD402 (a paid plan with no card) and GD409 (a third Free house).
CREATE OR REPLACE FUNCTION owner_set_property_plan(p_workspace_id uuid, p_property_id uuid, p_plan text)
  RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_before text;
    v_free integer;
  BEGIN
    IF NOT public.app_caller_owns(p_workspace_id) THEN
      RAISE EXCEPTION 'not the owner' USING ERRCODE = 'GD403';
    END IF;
    PERFORM 1 FROM public.workspace w
     WHERE w.id = p_workspace_id AND w.status = 'active' FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'no active account' USING ERRCODE = 'GD404';
    END IF;
    SELECT p.plan INTO v_before FROM public.property p
     WHERE p.id = p_property_id AND p.workspace_id = p_workspace_id AND p.status = 'active'
     FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'no active house' USING ERRCODE = 'GD404';
    END IF;
    IF v_before = p_plan THEN
      RETURN v_before;
    END IF;
    IF p_plan = 'free' THEN
      SELECT count(*) INTO v_free FROM public.property p
       WHERE p.workspace_id = p_workspace_id AND p.status = 'active' AND p.plan = 'free';
      IF v_free >= 2 THEN
        RAISE EXCEPTION 'free_limit_reached' USING ERRCODE = 'GD409';
      END IF;
    ELSIF NOT EXISTS (
      SELECT 1 FROM public.plan_card c WHERE c.workspace_id = p_workspace_id AND c.removed_at IS NULL
    ) THEN
      RAISE EXCEPTION 'no card' USING ERRCODE = 'GD402';
    END IF;
    UPDATE public.property p SET plan = p_plan, updated_at = now() WHERE p.id = p_property_id;
    -- An A7 page opened before this change is stale (its save checks this stamp).
    UPDATE public.workspace w SET plan_changed_at = now() WHERE w.id = p_workspace_id;
    INSERT INTO public.security_event
      (type, outcome, actor_user_id, workspace_id, target_type, target_id, metadata)
    VALUES ('property.plan_changed', 'success', public.app_current_user_id(), p_workspace_id,
      'property', p_property_id::text, jsonb_build_object('from', v_before, 'to', p_plan));
    RETURN v_before;
  END
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION owner_set_property_plan(uuid, uuid, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION owner_set_property_plan(uuid, uuid, text) TO guidesk_app;
--> statement-breakpoint
-- 0066's guard, with one more case: the owner with a card on file picks a new house's plan (Q12).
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
    IF v_extra IS NOT DISTINCT FROM NEW.plan THEN
      RETURN NEW;
    END IF;
    IF NEW.workspace_id = public.app_current_workspace_id()
      AND public.app_current_workspace_role() = 'owner' AND EXISTS (
      SELECT 1 FROM public.plan_card c
       WHERE c.workspace_id = NEW.workspace_id AND c.removed_at IS NULL
    ) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'plan_not_writable' USING ERRCODE = 'insufficient_privilege';
  END
  $$;
--> statement-breakpoint
-- 0014's and 0015's purges, which now leave an account whose card the gateway still holds: the worker
-- deletes the card first, and the next day's run tries again (research R11).
CREATE OR REPLACE FUNCTION purge_due_workspaces()
  RETURNS TABLE (purged_workspace_id uuid, purged_name text)
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
DECLARE
  due record;
BEGIN
  FOR due IN
    SELECT w.id, w.name FROM public.workspace w
    WHERE w.status = 'pending_deletion' AND w.purge_after <= now()
      AND NOT EXISTS (
        SELECT 1 FROM public.plan_card c
        WHERE c.workspace_id = w.id AND c.token_ciphertext IS NOT NULL
      )
    FOR UPDATE
  LOOP
    INSERT INTO public.security_event (type, outcome, workspace_id, target_type, target_id)
    VALUES ('workspace.purged', 'success', due.id, 'workspace', due.id::text);
    DELETE FROM public.workspace w WHERE w.id = due.id;
    purged_workspace_id := due.id;
    purged_name := due.name;
    RETURN NEXT;
  END LOOP;
END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION purge_account(p_user_id text)
  RETURNS text
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
DECLARE
  pseudonym text := 'deleted:' || left(replace(gen_random_uuid()::text, '-', ''), 16);
  account_email text;
  email_hash text;
BEGIN
  PERFORM 1 FROM public.account_deletion_request r
  WHERE r.user_id = p_user_id AND r.status = 'scheduled' AND r.purge_after <= now()
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no deletion due for this account' USING ERRCODE = 'GD410';
  END IF;
  PERFORM 1 FROM public.workspace w
  WHERE w.id IN (
    SELECT own.workspace_id FROM public.membership own
    WHERE own.user_id = p_user_id AND own.role = 'owner'
  )
  FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM public.membership own
    WHERE own.user_id = p_user_id AND own.role = 'owner'
      AND EXISTS (
        SELECT 1 FROM public.membership other
        WHERE other.workspace_id = own.workspace_id AND other.user_id <> p_user_id
      )
  ) THEN
    RAISE EXCEPTION 'owns a workspace with other members' USING ERRCODE = 'GD409';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.membership own
      JOIN public.plan_card c ON c.workspace_id = own.workspace_id
     WHERE own.user_id = p_user_id AND own.role = 'owner' AND c.token_ciphertext IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'a card is still at the gateway' USING ERRCODE = 'GD409';
  END IF;
  SELECT lower(btrim(u.email)) INTO account_email FROM public."user" u WHERE u.id = p_user_id;
  email_hash := encode(sha256(convert_to(coalesce(account_email, ''), 'UTF8')), 'hex');

  INSERT INTO public.security_event (type, outcome, workspace_id, target_type, target_id)
  SELECT 'workspace.purged', 'success', own.workspace_id, 'workspace', own.workspace_id::text
  FROM public.membership own WHERE own.user_id = p_user_id AND own.role = 'owner';
  DELETE FROM public.workspace w
  WHERE w.id IN (
    SELECT own.workspace_id FROM public.membership own
    WHERE own.user_id = p_user_id AND own.role = 'owner'
  );

  PERFORM set_config('app.security_event_pseudonymize', 'on', true);
  UPDATE public.security_event e SET actor_user_id = pseudonym WHERE e.actor_user_id = p_user_id;
  UPDATE public.security_event e
  SET metadata = jsonb_set(e.metadata, '{new_owner}', to_jsonb(pseudonym))
  WHERE e.metadata ->> 'new_owner' = p_user_id;
  PERFORM set_config('app.security_event_pseudonymize', 'off', true);

  IF account_email IS NOT NULL THEN
    DELETE FROM public.invitation i WHERE i.email = account_email;
    -- Compared by suffix, not LIKE: addresses may contain _ or %.
    DELETE FROM public.verification v
    WHERE right(v.identifier, length(account_email)) = account_email;
  END IF;
  DELETE FROM public.auth_lockout l WHERE l.key IN ('user:' || p_user_id, 'email:' || email_hash);
  DELETE FROM public.rate_limit_bucket b
  WHERE right(b.key, length(p_user_id) + 1) = ':' || p_user_id
     OR right(b.key, length(email_hash) + 1) = ':' || email_hash;
  DELETE FROM public."user" u WHERE u.id = p_user_id;
  UPDATE public.account_deletion_request r
  SET status = 'completed', user_id = pseudonym
  WHERE r.user_id = p_user_id;
  INSERT INTO public.security_event (type, outcome, actor_user_id, target_type)
  VALUES ('account.deleted', 'success', pseudonym, 'user');
  RETURN pseudonym;
END
$$;
