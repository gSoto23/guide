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
import { currentBusinessAccess, withRlsContext, type DbHandle } from "@guidesk/db";
import { ApiProblem } from "../common/problem.js";
import { REQUEST_DB_HANDLE } from "../database/database.module.js";
import { SecurityLogService } from "../security-log/security-log.service.js";

const OWNER_ONLY = "guidesk:providerOwnerOnly";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ProviderRole = "owner" | "cashier";

export interface ProviderAccess {
  businessId: string;
  accessId: string;
  role: ProviderRole;
}

declare module "fastify" {
  interface FastifyRequest {
    /** The caller's access at the route's business, set by ProviderAccessGuard (spec 029). */
    providerAccess?: ProviderAccess;
  }
}

/**
 * Provider routes (spec 029 R1, contracts/provider-api.md): the caller needs a not-removed access
 * at the route's business, found by the database's own `app_business_access` from the verified
 * email. Anything else answers 404, never 403, so a business's existence does not leak; owner-only
 * routes answer a Caja 404 too. The RLS interceptor then sets the business settings from
 * `request.providerAccess`, so admin routes that share the `:businessId` name never get them.
 */
@Injectable()
export class ProviderAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly securityLog: SecurityLogService,
    @Inject(REQUEST_DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const auth = request.auth;
    if (!auth) throw new ApiProblem(401, "unauthenticated");
    const params = request.params as Record<string, string | undefined>;
    // One spelling per ID, so rate-limit keys, locks and logs never see case variants.
    for (const [name, value] of Object.entries(params)) {
      if (value && UUID.test(value)) params[name] = value.toLowerCase();
    }
    const businessId = params.businessId ?? "";
    const access = UUID.test(businessId)
      ? await withRlsContext(this.handle.db, { userId: auth.user.id, businessId }, (tx) =>
          currentBusinessAccess(tx),
        )
      : null;
    if (!access) {
      await this.securityLog.record({
        type: "access.cross_business_denied",
        outcome: "denied",
        actorUserId: auth.user.id,
        targetType: "business",
        targetId: UUID.test(businessId) ? businessId : null,
      });
      throw new ApiProblem(404, "not_found");
    }
    if (this.reflector.get<boolean | undefined>(OWNER_ONLY, context.getHandler())) {
      if (access.role !== "owner") {
        await this.securityLog.record({
          type: "access.role_denied",
          outcome: "denied",
          actorUserId: auth.user.id,
          targetType: "business",
          targetId: businessId,
          metadata: { capability: "provider.owner", role: access.role },
        });
        throw new ApiProblem(404, "not_found");
      }
    }
    request.providerAccess = access;
    return true;
  }
}

export interface ProviderActionOptions {
  /** Dueño only (spec 029 Q7); a Caja gets 404. */
  ownerOnly?: boolean;
}

/** A route under `/v1/provider/businesses/:businessId`. */
export function ProviderAction(options: ProviderActionOptions = {}) {
  return applyDecorators(
    SetMetadata(OWNER_ONLY, options.ownerOnly ?? false),
    UseGuards(ProviderAccessGuard),
  );
}
