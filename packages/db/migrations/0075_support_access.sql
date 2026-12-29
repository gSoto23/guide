-- Spec 046 part C (ADR-0018): a Guidesk administrator's support access to one host workspace, for
-- 60 minutes, with a passkey and a reason. No data is changed or dropped.
--
-- * support_access: owner only (RLS forced, a policy for the owner alone, no grant to guidesk_app).
-- * Support is never a workspace role: app.workspace_role stays empty, so no existing policy grants
--   support anything. withRlsContext sets app.support_access_id from app_support_access_id(), and
--   app_is_support() re-reads that row on every check (open, unexpired, still staff, the caller's
--   own access to this workspace, active workspace, no membership).
-- * Support policies exist only on the tables the support routes use; every other table, stay
--   among them, stays closed to support.
-- * support_guard() refuses a house's removal, restore, plan or workspace change and a guide's move;
--   support_audit() records every support write in admin_action, in the write's transaction.
CREATE TABLE "support_access" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_user_id" text NOT NULL,
	"workspace_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"end_reason" text,
	"changed" boolean DEFAULT false NOT NULL,
	"changed_property_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"changed_outside" text[] DEFAULT '{}'::text[] NOT NULL,
	"owner_notified_at" timestamp with time zone,
	CONSTRAINT "support_access_reason_length" CHECK (char_length("support_access"."reason") BETWEEN 3 AND 200),
	CONSTRAINT "support_access_expiry" CHECK ("support_access"."expires_at" > "support_access"."opened_at" AND "support_access"."expires_at" <= "support_access"."opened_at" + interval '60 minutes'),
	CONSTRAINT "support_access_end_reason_valid" CHECK ("support_access"."end_reason" IS NULL OR "support_access"."end_reason" IN ('exit', 'replaced', 'staff_removed', 'expired')),
	CONSTRAINT "support_access_ended_consistent" CHECK (("support_access"."ended_at" IS NULL) = ("support_access"."end_reason" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "session_assurance" ADD COLUMN "support_entry_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "support_access" ADD CONSTRAINT "support_access_staff_user_id_user_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_access" ADD CONSTRAINT "support_access_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "support_access_one_open" ON "support_access" USING btree ("staff_user_id") WHERE "support_access"."ended_at" IS NULL;--> statement-breakpoint
CREATE INDEX "support_access_workspace_idx" ON "support_access" USING btree ("workspace_id","opened_at");--> statement-breakpoint
CREATE INDEX "support_access_sweep_idx" ON "support_access" USING btree ("expires_at") WHERE "support_access"."ended_at" IS NULL;
--> statement-breakpoint
ALTER TABLE support_access ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE support_access FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY support_access_system ON support_access FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
REVOKE ALL ON support_access FROM guidesk_app;
--> statement-breakpoint

-- 1. The caller's open support access to a workspace, or null. SECURITY DEFINER: the request role
-- has no grant on support_access, user.is_staff or another workspace's rows. A member of the
-- workspace never gets support there (their membership role applies).
CREATE OR REPLACE FUNCTION app_support_access_id(p_workspace_id uuid, p_user_id text) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT a.id FROM public.support_access a
    JOIN public."user" u ON u.id = a.staff_user_id
    JOIN public.workspace w ON w.id = a.workspace_id
    WHERE a.workspace_id = p_workspace_id
      AND a.staff_user_id = p_user_id
      AND p_user_id = public.app_current_user_id()
      AND u.is_staff IS TRUE
      AND a.ended_at IS NULL
      AND a.expires_at > now()
      AND w.status = 'active'
      AND NOT EXISTS (
        SELECT 1 FROM public.membership m
         WHERE m.workspace_id = p_workspace_id AND m.user_id = p_user_id
      )
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_support_access_id(uuid, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_support_access_id(uuid, text) TO guidesk_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_current_support_access_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.support_access_id', true), '')::uuid $$;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_current_support_access_id() TO guidesk_app;
--> statement-breakpoint
-- True while the request runs in a live support access. The setting alone grants nothing: the row
-- is read again, so an access that ended, expired or lost its staff flag stops at once. Policies
-- call it as (SELECT app_is_support()) so it runs once per statement.
CREATE OR REPLACE FUNCTION app_is_support() RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT public.app_current_workspace_role() IS NULL
      AND public.app_current_support_access_id() IS NOT NULL
      AND public.app_current_support_access_id() IS NOT DISTINCT FROM public.app_support_access_id(
        public.app_current_workspace_id(), public.app_current_user_id())
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_is_support() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_is_support() TO guidesk_app;
--> statement-breakpoint

-- 2. Ending an access, with its admin record and the owner's security event, in one place: «Salir»,
-- a second entry (replaced), the sweep (expired) and the end of the staff role. Owner only.
CREATE OR REPLACE FUNCTION support_access_close(p_access_id uuid, p_reason text) RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_row public.support_access%ROWTYPE;
  BEGIN
    -- An access closed by the sweep ended when its time did.
    UPDATE public.support_access
       SET ended_at = CASE WHEN p_reason = 'expired' THEN LEAST(now(), expires_at) ELSE now() END,
           end_reason = p_reason
     WHERE id = p_access_id AND ended_at IS NULL
     RETURNING * INTO v_row;
    IF NOT FOUND THEN
      RETURN false;
    END IF;
    INSERT INTO public.admin_action (staff_user_id, action, target_kind, target_id, after)
    VALUES (v_row.staff_user_id, 'support.ended', 'support_access', v_row.id::text,
      jsonb_build_object('workspaceId', v_row.workspace_id, 'endReason', p_reason,
        'changed', v_row.changed));
    INSERT INTO public.security_event (type, outcome, actor_user_id, workspace_id, target_type,
      target_id, metadata)
    VALUES ('support.access_ended', 'success', NULL, v_row.workspace_id, 'support_access',
      v_row.id::text, jsonb_build_object('supportAccessId', v_row.id, 'endReason', p_reason,
        'changed', v_row.changed));
    RETURN true;
  END
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION support_access_close(uuid, text) FROM PUBLIC;
--> statement-breakpoint
-- Removing the staff role («Usuarios» or staff:revoke) ends the open access in the same
-- transaction (FR-C06). Even without it, app_support_access_id() reads the flag on every check.
CREATE OR REPLACE FUNCTION support_access_staff_removed() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_id uuid;
  BEGIN
    FOR v_id IN SELECT id FROM public.support_access
                 WHERE staff_user_id = NEW.id AND ended_at IS NULL LOOP
      PERFORM public.support_access_close(v_id, 'staff_removed');
    END LOOP;
    RETURN NEW;
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER support_access_staff_removed AFTER UPDATE OF is_staff ON "user"
  FOR EACH ROW WHEN (OLD.is_staff IS TRUE AND NEW.is_staff IS NOT TRUE)
  EXECUTE FUNCTION support_access_staff_removed();
--> statement-breakpoint

-- 3. What support may never do, even if a route forgot (FR-C13). Plans are already refused to the
-- request role by property_plan_guard; support has no DELETE policy on property or guide.
CREATE OR REPLACE FUNCTION support_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF current_user <> 'guidesk_app' OR NOT public.app_is_support() THEN
      RETURN COALESCE(NEW, OLD);
    END IF;
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'support_not_allowed' USING ERRCODE = 'insufficient_privilege';
    END IF;
    -- Nested: PL/pgSQL resolves a record's fields even behind a false AND.
    IF TG_TABLE_NAME = 'property' THEN
      IF NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
        OR NEW.status IS DISTINCT FROM OLD.status
        OR NEW.plan IS DISTINCT FROM OLD.plan
        OR NEW.removed_at IS DISTINCT FROM OLD.removed_at
        OR NEW.removed_by IS DISTINCT FROM OLD.removed_by
        OR NEW.purge_after IS DISTINCT FROM OLD.purge_after THEN
        RAISE EXCEPTION 'support_not_allowed' USING ERRCODE = 'insufficient_privilege';
      END IF;
    ELSIF TG_TABLE_NAME = 'guide' THEN
      IF NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
        OR NEW.property_id IS DISTINCT FROM OLD.property_id THEN
        RAISE EXCEPTION 'support_not_allowed' USING ERRCODE = 'insufficient_privilege';
      END IF;
    END IF;
    RETURN NEW;
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER property_support_guard BEFORE UPDATE OR DELETE ON property
  FOR EACH ROW EXECUTE FUNCTION support_guard();
--> statement-breakpoint
CREATE TRIGGER guide_support_guard BEFORE UPDATE OR DELETE ON guide
  FOR EACH ROW EXECUTE FUNCTION support_guard();
--> statement-breakpoint

-- 4. Every support write, in the admin audit log, in the write's transaction (FR-C21). Restricted
-- columns are recorded only as changed; texts are cut at 1 000 characters; a record past 10 000
-- bytes keeps the column names only (the table allows 16 KB, and jsonb prints wider).
CREATE OR REPLACE FUNCTION support_masked(p_table text, p_column text) RETURNS boolean
  LANGUAGE sql IMMUTABLE
  AS $$
    SELECT p_column ~* '(ciphertext|secret|password|token|fingerprint|otp)'
      OR (p_table = 'restricted_value' AND p_column IN ('value_ciphertext', 'public_value'))
      OR (p_table = 'property' AND p_column = 'check_in_note')
      OR (p_table = 'calendar_feed' AND p_column IN ('url_ciphertext', 'url_fingerprint'))
      OR (p_table = 'guide_version' AND p_column = 'snapshot')
  $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION support_snapshot_value(p_table text, p_column text, p_value jsonb)
  RETURNS jsonb
  LANGUAGE sql IMMUTABLE
  AS $$
    SELECT CASE
      WHEN p_value IS NULL OR p_value = 'null'::jsonb THEN 'null'::jsonb
      WHEN public.support_masked(p_table, p_column) THEN '"changed"'::jsonb
      WHEN jsonb_typeof(p_value) = 'string' AND char_length(p_value #>> '{}') > 1000
        THEN to_jsonb(left(p_value #>> '{}', 1000) || '…[cut]')
      ELSE p_value
    END
  $$;
--> statement-breakpoint
-- The house a support write belongs to, for the owner's email; null for account-wide rows
-- (shared blocks, media). Called by support_audit(), which runs as the owner.
CREATE OR REPLACE FUNCTION support_row_property(p_table text, p_row jsonb) RETURNS uuid
  LANGUAGE plpgsql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_guide uuid;
  BEGIN
    IF p_table = 'property' THEN
      RETURN (p_row ->> 'id')::uuid;
    ELSIF p_row ? 'property_id' AND p_row ->> 'property_id' IS NOT NULL THEN
      RETURN (p_row ->> 'property_id')::uuid;
    ELSIF p_row ? 'guide_id' THEN
      v_guide := (p_row ->> 'guide_id')::uuid;
    ELSIF p_table = 'guide_section' THEN
      v_guide := (p_row ->> 'guide_id')::uuid;
    ELSIF p_table = 'guide_item' AND p_row ->> 'section_id' IS NOT NULL THEN
      SELECT s.guide_id INTO v_guide FROM public.guide_section s
       WHERE s.id = (p_row ->> 'section_id')::uuid;
    ELSIF p_table = 'guide_item_text' THEN
      SELECT s.guide_id INTO v_guide FROM public.guide_item i
        JOIN public.guide_section s ON s.id = i.section_id
       WHERE i.id = (p_row ->> 'item_id')::uuid;
    END IF;
    IF v_guide IS NULL THEN
      RETURN NULL;
    END IF;
    RETURN (SELECT g.property_id FROM public.guide g WHERE g.id = v_guide);
  END
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION support_row_property(text, jsonb) FROM PUBLIC;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION support_audit() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
  DECLARE
    v_access uuid;
    v_old jsonb;
    v_new jsonb;
    v_row jsonb;
    v_key text;
    v_before jsonb := '{}'::jsonb;
    v_after jsonb := '{}'::jsonb;
    v_property uuid;
    v_target text;
  BEGIN
    IF NOT public.app_is_support() THEN
      RETURN NULL;
    END IF;
    v_access := public.app_current_support_access_id();
    IF TG_OP <> 'INSERT' THEN v_old := to_jsonb(OLD); END IF;
    IF TG_OP <> 'DELETE' THEN v_new := to_jsonb(NEW); END IF;
    v_row := COALESCE(v_new, v_old);
    FOR v_key IN SELECT jsonb_object_keys(v_row) LOOP
      IF TG_OP = 'UPDATE' AND (v_old -> v_key) IS NOT DISTINCT FROM (v_new -> v_key) THEN
        CONTINUE;
      END IF;
      IF v_old IS NOT NULL AND v_old -> v_key <> 'null'::jsonb THEN
        v_before := v_before || jsonb_build_object(v_key,
          public.support_snapshot_value(TG_TABLE_NAME, v_key, v_old -> v_key));
      END IF;
      IF v_new IS NOT NULL AND (TG_OP = 'UPDATE' OR v_new -> v_key <> 'null'::jsonb) THEN
        v_after := v_after || jsonb_build_object(v_key,
          public.support_snapshot_value(TG_TABLE_NAME, v_key, v_new -> v_key));
      END IF;
    END LOOP;
    IF TG_OP = 'UPDATE' AND v_after = '{}'::jsonb THEN
      RETURN NULL;
    END IF;
    IF octet_length(v_before::text) > 10000 OR octet_length(v_after::text) > 10000 THEN
      SELECT COALESCE(jsonb_agg(k), '[]'::jsonb) INTO v_after
        FROM jsonb_object_keys(v_after || v_before) AS k;
      v_after := jsonb_build_object('columns', v_after);
      v_before := '{}'::jsonb;
    END IF;
    v_after := v_after || jsonb_build_object('supportAccessId', v_access);
    IF TG_OP = 'DELETE' THEN
      v_after := v_after || jsonb_build_object('deleted', true);
    END IF;
    v_target := left(COALESCE(v_row ->> 'id', v_row ->> 'item_id', v_row ->> 'guide_id',
      v_row ->> 'property_id', TG_TABLE_NAME), 64);
    v_property := public.support_row_property(TG_TABLE_NAME, v_row);
    INSERT INTO public.admin_action (staff_user_id, action, target_kind, target_id, before, after)
    VALUES (public.app_current_user_id(), 'support.changed', TG_TABLE_NAME, v_target,
      NULLIF(v_before, '{}'::jsonb), v_after);
    UPDATE public.support_access
       SET changed = true,
           changed_property_ids = CASE
             WHEN v_property IS NULL OR v_property = ANY (changed_property_ids)
               THEN changed_property_ids
             ELSE changed_property_ids || v_property
           END,
           changed_outside = CASE
             WHEN v_property IS NOT NULL OR TG_TABLE_NAME = ANY (changed_outside)
               THEN changed_outside
             ELSE changed_outside || TG_TABLE_NAME::text
           END
     WHERE id = v_access;
    RETURN NULL;
  END
  $$;
--> statement-breakpoint
-- Whether a row's writer wrote it in a support access of this workspace, for the host views that
-- show «Guidesk» instead of a name (FR-C18). Only for the request's own workspace.
CREATE OR REPLACE FUNCTION app_written_in_support(p_workspace uuid, p_user text, p_at timestamptz)
  RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT p_workspace = public.app_current_workspace_id() AND EXISTS (
      SELECT 1 FROM public.support_access sa
      WHERE sa.workspace_id = p_workspace
        AND sa.staff_user_id = p_user
        AND p_at >= sa.opened_at
        AND p_at <= COALESCE(sa.ended_at, sa.expires_at)
    )
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_written_in_support(uuid, text, timestamptz) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_written_in_support(uuid, text, timestamptz) TO guidesk_app;
--> statement-breakpoint
-- The reason of an access, for the owner's security log (FR-C22): only for an access to the
-- request's workspace, read by its owners and admins.
CREATE OR REPLACE FUNCTION app_support_reason(p_access uuid) RETURNS text
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
    SELECT sa.reason FROM public.support_access sa
    WHERE sa.id = p_access
      AND sa.workspace_id = public.app_current_workspace_id()
      AND public.app_current_workspace_role() IN ('owner', 'admin')
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_support_reason(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_support_reason(uuid) TO guidesk_app;
--> statement-breakpoint
-- 5. Support policies (FR-C12), only on the tables the support routes read and write (the route
-- table in specs/046-account-support/spec.md). Every other table, stay among them, keeps no policy
-- for support and stays closed. No DELETE on property, guide, shared_block or restricted_value.
-- The workspace row is readable (the plan guard and publishing read it) and lockable, never
-- writable: its UPDATE policy's check is false, so FOR UPDATE works and an UPDATE fails.
CREATE POLICY workspace_support_read ON workspace FOR SELECT TO guidesk_app
  USING (id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY workspace_support_lock ON workspace FOR UPDATE TO guidesk_app
  USING (id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (false);
--> statement-breakpoint
CREATE POLICY property_support_select ON property FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY property_support_insert ON property FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY property_support_update ON property FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_support_select ON guide FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_support_insert ON guide FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_support_update ON guide FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_section_support_select ON guide_section FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_section_support_insert ON guide_section FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_section_support_update ON guide_section FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_section_support_delete ON guide_section FOR DELETE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_item_support_select ON guide_item FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_item_support_insert ON guide_item FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_item_support_update ON guide_item FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_item_support_delete ON guide_item FOR DELETE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_item_text_support_select ON guide_item_text FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_item_text_support_insert ON guide_item_text FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_item_text_support_update ON guide_item_text FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_item_text_support_delete ON guide_item_text FOR DELETE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_topic_mark_support_select ON guide_topic_mark FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_topic_mark_support_insert ON guide_topic_mark FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_topic_mark_support_update ON guide_topic_mark FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_topic_mark_support_delete ON guide_topic_mark FOR DELETE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_version_support_select ON guide_version FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_version_support_insert ON guide_version FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY shared_block_support_select ON shared_block FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY shared_block_support_insert ON shared_block FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY shared_block_support_update ON shared_block FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_shared_link_support_select ON guide_shared_link FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_shared_link_support_insert ON guide_shared_link FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_shared_link_support_update ON guide_shared_link FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_shared_link_support_delete ON guide_shared_link FOR DELETE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY media_object_support_select ON media_object FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY media_object_support_insert ON media_object FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY media_object_support_update ON media_object FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY upload_support_select ON upload FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY upload_support_insert ON upload FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY upload_support_update ON upload FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY restricted_value_support_select ON restricted_value FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY restricted_value_support_insert ON restricted_value FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY restricted_value_support_update ON restricted_value FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY workspace_data_key_support_select ON workspace_data_key FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY workspace_data_key_support_insert ON workspace_data_key FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY calendar_feed_support_select ON calendar_feed FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY calendar_feed_support_insert ON calendar_feed FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY calendar_feed_support_update ON calendar_feed FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY listing_content_support_select ON listing_content FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY listing_content_support_update ON listing_content FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY guide_document_support_select ON guide_document FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY extra_support_select ON extra FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY extra_support_insert ON extra FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY extra_support_update ON extra FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY extra_support_delete ON extra FOR DELETE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY property_extras_contact_support_select ON property_extras_contact FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY property_extras_contact_support_insert ON property_extras_contact FOR INSERT TO guidesk_app
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY property_extras_contact_support_update ON property_extras_contact FOR UPDATE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()))
  WITH CHECK (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY property_extras_contact_support_delete ON property_extras_contact FOR DELETE TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY workspace_contact_support_select ON workspace_contact FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
CREATE POLICY ai_help_usage_support_select ON ai_help_usage FOR SELECT TO guidesk_app
  USING (workspace_id = app_current_workspace_id() AND (SELECT app_is_support()));
--> statement-breakpoint
-- The two views that show members what is set without a value also show it to support (they run
-- with their owner's rights and filter themselves). Same columns as before.
CREATE OR REPLACE VIEW restricted_value_public WITH (security_barrier = true) AS
  SELECT id, workspace_id, property_id, kind, label, section_kind, source,
         (value_ciphertext IS NOT NULL OR public_value IS NOT NULL) AS is_set,
         (public_value IS NOT NULL) AS is_public,
         value_set_at, updated_by, created_at, updated_at
  FROM restricted_value
  WHERE workspace_id = app_current_workspace_id()
    AND (app_current_workspace_role() IS NOT NULL OR app_is_support());
--> statement-breakpoint
CREATE OR REPLACE VIEW calendar_feed_public WITH (security_barrier = true) AS
  SELECT id, workspace_id, property_id, channel, channel_label, status, last_success_at,
         last_attempt_at, failing_since, last_error_code, created_at
  FROM calendar_feed
  WHERE workspace_id = app_current_workspace_id()
    AND (app_current_workspace_role() IS NOT NULL OR app_is_support());
--> statement-breakpoint
-- 6. The audit trigger on every table support writes (not upload or workspace_data_key, which hold
-- no host content).
CREATE TRIGGER property_support_audit AFTER INSERT OR UPDATE OR DELETE ON property
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER guide_support_audit AFTER INSERT OR UPDATE OR DELETE ON guide
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER guide_section_support_audit AFTER INSERT OR UPDATE OR DELETE ON guide_section
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER guide_item_support_audit AFTER INSERT OR UPDATE OR DELETE ON guide_item
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER guide_item_text_support_audit AFTER INSERT OR UPDATE OR DELETE ON guide_item_text
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER guide_topic_mark_support_audit AFTER INSERT OR UPDATE OR DELETE ON guide_topic_mark
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER guide_version_support_audit AFTER INSERT OR UPDATE OR DELETE ON guide_version
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER shared_block_support_audit AFTER INSERT OR UPDATE OR DELETE ON shared_block
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER guide_shared_link_support_audit AFTER INSERT OR UPDATE OR DELETE ON guide_shared_link
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER media_object_support_audit AFTER INSERT OR UPDATE OR DELETE ON media_object
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER restricted_value_support_audit AFTER INSERT OR UPDATE OR DELETE ON restricted_value
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER calendar_feed_support_audit AFTER INSERT OR UPDATE OR DELETE ON calendar_feed
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER listing_content_support_audit AFTER INSERT OR UPDATE OR DELETE ON listing_content
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER extra_support_audit AFTER INSERT OR UPDATE OR DELETE ON extra
  FOR EACH ROW EXECUTE FUNCTION support_audit();
--> statement-breakpoint
CREATE TRIGGER property_extras_contact_support_audit AFTER INSERT OR UPDATE OR DELETE ON property_extras_contact
  FOR EACH ROW EXECUTE FUNCTION support_audit();
