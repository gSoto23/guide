-- Spec 037 FR-010, FR-011: Guidesk staff delete a partner's demo workspace for them.
--
-- Same 30-day window as the owner's `schedule_workspace_deletion` (0014), with its own event type so
-- the log never says the owner did it. The function refuses anything that isn't a demo by itself:
-- no caller can point it at a host's real workspace. Raises GD403 when the caller isn't staff,
-- GD404 when the workspace doesn't exist, GD422 when it isn't a demo, GD409 when it isn't active.
CREATE OR REPLACE FUNCTION schedule_demo_deletion(p_workspace_id uuid)
  RETURNS timestamptz
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
DECLARE
  purge_at timestamptz := now() + interval '30 days';
  target public.workspace%ROWTYPE;
BEGIN
  IF NOT public.app_is_staff() THEN
    RAISE EXCEPTION 'not staff' USING ERRCODE = 'GD403';
  END IF;
  SELECT * INTO target FROM public.workspace w WHERE w.id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such workspace' USING ERRCODE = 'GD404';
  END IF;
  IF target.demo IS NOT TRUE THEN
    RAISE EXCEPTION 'not a demo workspace' USING ERRCODE = 'GD422';
  END IF;
  IF target.status <> 'active' THEN
    RAISE EXCEPTION 'workspace is not active' USING ERRCODE = 'GD409';
  END IF;
  UPDATE public.workspace w
  SET status = 'pending_deletion', deleted_at = now(), purge_after = purge_at
  WHERE w.id = p_workspace_id AND w.demo AND w.status = 'active';
  -- Open invitations stop working with the workspace, as in the owner's deletion.
  UPDATE public.invitation i SET status = 'revoked'
  WHERE i.workspace_id = p_workspace_id AND i.status = 'pending';
  INSERT INTO public.security_event (type, outcome, actor_user_id, workspace_id, target_type, target_id, metadata)
  VALUES ('workspace.demo_deletion_scheduled', 'success', public.app_current_user_id(), p_workspace_id,
          'workspace', p_workspace_id::text, jsonb_build_object('purge_after', purge_at));
  RETURN purge_at;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION schedule_demo_deletion(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION schedule_demo_deletion(uuid) TO guidesk_app;
--> statement-breakpoint
-- Spec 037 FR-012: an account has one active demo at a time, so a deleted demo isn't restored while
-- its owner has another one (GD409). The owner's row is locked first, as the demo command locks it,
-- so a restore and a new demo at the same moment can't both pass. The rest is 0014's function: GD403
-- when the caller isn't the owner, GD410 when there is nothing to restore or the window passed.
CREATE OR REPLACE FUNCTION restore_workspace(p_workspace_id uuid)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = pg_catalog, public
  AS $$
DECLARE
  caller text := public.app_current_user_id();
BEGIN
  IF NOT public.app_caller_owns(p_workspace_id) THEN
    RAISE EXCEPTION 'not the owner' USING ERRCODE = 'GD403';
  END IF;
  PERFORM 1 FROM public.workspace w
  WHERE w.id = p_workspace_id AND w.status = 'pending_deletion' AND w.purge_after > now();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'nothing to restore' USING ERRCODE = 'GD410';
  END IF;
  IF (SELECT w.demo FROM public.workspace w WHERE w.id = p_workspace_id) THEN
    PERFORM 1 FROM public."user" u WHERE u.id = caller FOR NO KEY UPDATE;
    IF EXISTS (
      SELECT 1
      FROM public.workspace w
      JOIN public.membership m ON m.workspace_id = w.id
      WHERE w.demo AND w.status = 'active' AND w.id <> p_workspace_id
        AND m.user_id = caller AND m.role = 'owner'
    ) THEN
      RAISE EXCEPTION 'another demo is active' USING ERRCODE = 'GD409';
    END IF;
  END IF;
  UPDATE public.workspace w
  SET status = 'active', deleted_at = NULL, purge_after = NULL
  WHERE w.id = p_workspace_id AND w.status = 'pending_deletion' AND w.purge_after > now();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'nothing to restore' USING ERRCODE = 'GD410';
  END IF;
  INSERT INTO public.security_event (type, outcome, actor_user_id, workspace_id, target_type, target_id)
  VALUES ('workspace.restored', 'success', caller, p_workspace_id,
          'workspace', p_workspace_id::text);
END
$$;
