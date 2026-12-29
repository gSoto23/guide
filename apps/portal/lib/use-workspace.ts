"use client";

import { useMemo } from "react";
import { useMeContext } from "./me-context";
import { workspaceApi, type WorkspaceApi } from "./properties-api";

export interface CurrentWorkspace {
  workspaceId: string;
  /** `support`: a Guidesk staff member inside the account for support, never a member (spec 046). */
  role: "owner" | "admin" | "agent" | "support";
  /** Owners and admins manage properties (FR-046); so does support, on its open routes. */
  canManage: boolean;
  /** Going to be deleted: the API answers only its restore (spec 038 FR-055). */
  pendingDeletion: boolean;
  api: WorkspaceApi;
}

/**
 * The current workspace, the caller's role there, and a client for its routes. During a support
 * access it is the client's account, whatever workspace the staff member last used.
 */
export function useWorkspace(): CurrentWorkspace | null {
  const context = useMeContext();
  const me = context?.me ?? null;
  const support = me?.support ?? null;
  const workspaceId = support?.workspaceId ?? me?.lastWorkspaceId ?? null;
  const membership = support
    ? undefined
    : me?.memberships.find((m) => m.workspaceId === workspaceId);
  const role = support ? "support" : (membership?.role ?? null);
  const pendingDeletion = membership?.status === "pending_deletion";
  return useMemo(
    () =>
      workspaceId && role
        ? {
            workspaceId,
            role,
            canManage: role !== "agent",
            pendingDeletion,
            api: workspaceApi(workspaceId),
          }
        : null,
    [workspaceId, role, pendingDeletion],
  );
}
