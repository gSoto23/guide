"use client";

import { useMemo } from "react";
import { useMeContext } from "./me-context";
import { workspaceApi, type WorkspaceApi } from "./properties-api";

export interface CurrentWorkspace {
  workspaceId: string;
  role: "owner" | "admin" | "agent";
  /** Owners and admins manage properties (FR-046). */
  canManage: boolean;
  /** Going to be deleted: the API answers only its restore (spec 038 FR-055). */
  pendingDeletion: boolean;
  api: WorkspaceApi;
}

/** The current workspace, the caller's role there, and a client for its routes. */
export function useWorkspace(): CurrentWorkspace | null {
  const context = useMeContext();
  const me = context?.me ?? null;
  const workspaceId = me?.lastWorkspaceId ?? null;
  const membership = me?.memberships.find((m) => m.workspaceId === workspaceId);
  const role = membership?.role ?? null;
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
