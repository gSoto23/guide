import { z } from "zod";

/** Contracts for /api/v1/workspaces and /api/v1/me/current-workspace (US4, T082, T083). */
export const workspaceNameSchema = z.string().trim().min(1).max(80);

export const createWorkspaceSchema = z.object({ name: workspaceNameSchema }).strict();
export type CreateWorkspaceBody = z.infer<typeof createWorkspaceSchema>;

export const updateWorkspaceSchema = z.object({ name: workspaceNameSchema }).strict();
export type UpdateWorkspaceBody = z.infer<typeof updateWorkspaceSchema>;

export const workspaceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  status: z.enum(["active", "pending_deletion"]),
  /** The caller's role in this workspace. */
  role: z.enum(["owner", "admin", "agent"]),
  createdAt: z.iso.datetime(),
  /** When a workspace pending deletion is permanently deleted (FR-027); null otherwise. */
  purgeAfter: z.iso.datetime().nullable(),
});
export type Workspace = z.infer<typeof workspaceSchema>;

export const currentWorkspaceSchema = z.object({ workspaceId: z.uuid() }).strict();
export type CurrentWorkspaceBody = z.infer<typeof currentWorkspaceSchema>;

/**
 * Spec 026: how guests send extras requests to the workspace, and the host's urgent phone
 * («Cómo te llegan los pedidos», FR-024). Phones are stored as digits with the country code.
 */
export interface WorkspaceContact {
  whatsappNumber: string | null;
  whatsappEnabled: boolean;
  email: string | null;
  emailEnabled: boolean;
  /** Defaults to the WhatsApp number when empty. */
  urgentPhone: string | null;
  version: number;
}

export const workspaceContactPutSchema = z
  .object({
    /** Any common format; the API stores digits (8–15). */
    whatsappNumber: z.string().trim().max(40).nullable(),
    whatsappEnabled: z.boolean(),
    email: z.email().max(254).nullable(),
    emailEnabled: z.boolean(),
    urgentPhone: z.string().trim().max(40).nullable(),
    version: z.int().min(0),
  })
  .strict();
export type WorkspaceContactPutBody = z.infer<typeof workspaceContactPutSchema>;
