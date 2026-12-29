import type { Role } from "./index.js";

/** Capabilities from the permission matrix in spec 001 FR-016 (research R3). */
export const CAPABILITIES = [
  "workspace.settings",
  "workspace.billing",
  "members.manage",
  "workspace.ownership",
  "properties.manage",
  "conversations.handle",
  "restricted.reveal",
  "security_log.view",
  "earnings.manage",
] as const;
export type Capability = (typeof CAPABILITIES)[number];

/**
 * Who acts in a workspace: a member's role, or Guidesk support (spec 046 part C), which is never a
 * membership and is allowed only on the routes marked for it.
 */
export type WorkspaceActor = Role | "support";

const OWNER_ADMIN: readonly WorkspaceActor[] = ["owner", "admin"];

/**
 * The single policy map (research R3). RLS enforces the same rules again in the database.
 * Agents never reveal restricted values (decided 2026-11-14).
 */
const MATRIX: Record<Capability, readonly WorkspaceActor[]> = {
  "workspace.settings": OWNER_ADMIN,
  "workspace.billing": ["owner"],
  "members.manage": OWNER_ADMIN,
  "workspace.ownership": ["owner"],
  // Spec 046 FR-C14: support edits houses, guides and extras, and nothing else.
  "properties.manage": ["owner", "admin", "support"],
  "conversations.handle": ["owner", "admin", "agent"],
  "restricted.reveal": OWNER_ADMIN,
  "security_log.view": OWNER_ADMIN,
  // Spec 031 (plan §7.1): earnings and payout details, never the invitado.
  "earnings.manage": OWNER_ADMIN,
};

/** True when the role grants the capability. A missing role (not a member) grants nothing. */
export function can(role: WorkspaceActor | null | undefined, capability: Capability): boolean {
  return role ? MATRIX[capability].includes(role) : false;
}

/** Roles an invitation may grant: ownership only moves through a transfer (FR-016, FR-026). */
export const INVITABLE_ROLES = ["admin", "agent"] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

/**
 * Whether an actor may change or remove a member (AC-SEC-003): owners and admins manage admins
 * and agents, never the owner's row; no one manages themselves through these actions.
 */
export function canManageMember(
  actor: { role: WorkspaceActor | null; userId: string },
  target: { role: Role; userId: string },
): boolean {
  if (!can(actor.role, "members.manage")) return false;
  if (target.role === "owner") return false;
  return actor.userId !== target.userId;
}
