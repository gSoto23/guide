import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UseGuards,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { FastifyRequest } from "fastify";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { can, type Capability, type WorkspaceActor } from "@guidesk/domain";
import { membership, supportAccess, user, workspace, type DbHandle } from "@guidesk/db";
import { MfaGuard, StepUpGuard } from "../auth/step-up.guard.js";
import { ApiProblem } from "../common/problem.js";
import { DB_HANDLE } from "../database/database.module.js";
import { SecurityLogService } from "../security-log/security-log.service.js";

const CAPABILITY = "guidesk:capability";
const ALLOW_PENDING = "guidesk:allowPendingDeletion";
const DENIED_AS = "guidesk:deniedAs";
const SUPPORT = "guidesk:support";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

declare module "fastify" {
  interface FastifyRequest {
    /** The caller's role in the route's workspace, set by WorkspaceAccessGuard. */
    workspaceRole?: WorkspaceActor;
    /** Spec 046: the support access a Guidesk administrator entered with, when the role is support. */
    supportAccessId?: string;
  }
}

/**
 * Workspace routes (FR-016, FR-017): a non-member gets 404, never 403, and the attempt is logged
 * (AC-SEC-004); a member whose role lacks the capability gets 403.
 */
@Injectable()
export class WorkspaceAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly securityLog: SecurityLogService,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const auth = request.auth;
    if (!auth) throw new ApiProblem(401, "unauthenticated");
    const params = request.params as Record<string, string | undefined>;
    // One spelling per ID, so rate-limit keys, locks, and logs never see case variants (T103).
    for (const [name, value] of Object.entries(params)) {
      if (value && UUID.test(value)) params[name] = value.toLowerCase();
    }
    const workspaceId = params.workspaceId ?? "";
    const [row] = UUID.test(workspaceId)
      ? await this.handle.db
          .select({ role: membership.role, status: workspace.status })
          .from(membership)
          .innerJoin(workspace, eq(workspace.id, membership.workspaceId))
          .where(and(eq(membership.workspaceId, workspaceId), eq(membership.userId, auth.user.id)))
          .limit(1)
      : [];
    // A workspace pending deletion exists only for its owner (FR-027).
    if (row && row.status === "pending_deletion" && row.role !== "owner") {
      throw new ApiProblem(404, "not_found");
    }
    if (!row) {
      const access =
        auth.user.isStaff && UUID.test(workspaceId)
          ? await this.openSupportAccess(workspaceId, auth.user.id)
          : null;
      if (access) return this.admitSupport(context, request, workspaceId, access);
      await this.securityLog.record({
        type: "access.cross_workspace_denied",
        outcome: "denied",
        actorUserId: auth.user.id,
        targetType: "workspace",
        targetId: UUID.test(workspaceId) ? workspaceId : null,
      });
      // Staff see every account in Admin, so this code tells them nothing new (FR-C33).
      throw new ApiProblem(404, auth.user.isStaff ? "support_access_closed" : "not_found");
    }
    request.workspaceRole = row.role;
    if (
      row.status === "pending_deletion" &&
      !this.reflector.get<boolean | undefined>(ALLOW_PENDING, context.getHandler())
    ) {
      throw new ApiProblem(
        409,
        "workspace_pending_deletion",
        "This workspace is scheduled for deletion. Restore it first.",
      );
    }
    const capability = this.reflector.get<Capability | undefined>(CAPABILITY, context.getHandler());
    if (capability && !can(row.role, capability)) {
      // Logged for every role, including attempts at owner-only actions (AC-SEC-003, T103).
      await this.securityLog.record({
        type: "access.role_denied",
        outcome: "denied",
        actorUserId: auth.user.id,
        workspaceId,
        targetType: "workspace",
        targetId: workspaceId,
        metadata: { capability, role: row.role },
      });
      // Feed and connection routes answer agents 404, so their existence is not revealed
      // (feature 002 contracts: cross-cutting guarantees). The refusal is still logged.
      if (this.reflector.get<string | undefined>(DENIED_AS, context.getHandler()) === "not_found") {
        throw new ApiProblem(404, "not_found");
      }
      throw new ApiProblem(403, "forbidden", "Your role does not allow this action.");
    }
    return true;
  }

  /**
   * The caller's open support access to this workspace (spec 046 FR-C10), read at the moment of
   * the request: not ended, not expired, still staff, the workspace active. RLS reads it again.
   */
  private async openSupportAccess(workspaceId: string, userId: string): Promise<string | null> {
    const [access] = await this.handle.db
      .select({ id: supportAccess.id })
      .from(supportAccess)
      .innerJoin(user, eq(user.id, supportAccess.staffUserId))
      .innerJoin(workspace, eq(workspace.id, supportAccess.workspaceId))
      .where(
        and(
          eq(supportAccess.workspaceId, workspaceId),
          eq(supportAccess.staffUserId, userId),
          isNull(supportAccess.endedAt),
          gt(supportAccess.expiresAt, sql`now()`),
          eq(user.isStaff, true),
          eq(workspace.status, "active"),
        ),
      )
      .limit(1);
    return access?.id ?? null;
  }

  /** Support passes only routes marked for it (FR-C11); any other answers 404 and is logged. */
  private async admitSupport(
    context: ExecutionContext,
    request: FastifyRequest,
    workspaceId: string,
    accessId: string,
  ): Promise<boolean> {
    const open = this.reflector.get<boolean | undefined>(SUPPORT, context.getHandler()) === true;
    const capability = this.reflector.get<Capability | undefined>(CAPABILITY, context.getHandler());
    if (!open || (capability && !can("support", capability))) {
      await this.securityLog.record({
        type: "access.support_denied",
        outcome: "denied",
        actorUserId: request.auth?.user.id ?? null,
        workspaceId,
        targetType: "workspace",
        targetId: workspaceId,
        metadata: { supportAccessId: accessId },
      });
      throw new ApiProblem(404, "not_found");
    }
    request.workspaceRole = "support";
    request.supportAccessId = accessId;
    return true;
  }
}

export interface WorkspaceActionOptions {
  capability?: Capability;
  /** Re-authentication within 10 minutes (contracts: SU). */
  stepUp?: boolean;
  /** A second factor where the MFA threshold applies (contracts: MFA). */
  mfa?: boolean;
  /** The route also works while the workspace is pending deletion (owner only: read, restore). */
  allowPendingDeletion?: boolean;
  /** Answer a role refusal with 404 instead of 403 (feed, CSV, and locked-field routes). */
  deniedAs?: "not_found";
  /**
   * Open to Guidesk support (spec 046 FR-C11, the spec's route table). Every route without it
   * answers support 404, including routes added later.
   */
  support?: true;
}

/**
 * A workspace-scoped action. Guards run in this order: membership and role, then step-up, then
 * MFA, so an agent sees 403 rather than a re-authentication prompt.
 */
export function WorkspaceAction(options: WorkspaceActionOptions = {}) {
  return applyDecorators(
    SetMetadata(CAPABILITY, options.capability),
    SetMetadata(ALLOW_PENDING, options.allowPendingDeletion ?? false),
    SetMetadata(DENIED_AS, options.deniedAs),
    SetMetadata(SUPPORT, options.support === true),
    UseGuards(
      WorkspaceAccessGuard,
      ...(options.stepUp ? [StepUpGuard] : []),
      ...(options.mfa ? [MfaGuard] : []),
    ),
  );
}
