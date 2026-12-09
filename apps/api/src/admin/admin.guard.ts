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
import { eq } from "drizzle-orm";
import { isStaffPasskeyRecent, isStepUpFresh } from "@guidesk/domain";
import { user, type DbHandle } from "@guidesk/db";
import { AssuranceService } from "../auth/assurance.service.js";
import { ApiProblem } from "../common/problem.js";
import { DB_HANDLE } from "../database/database.module.js";

const ADMIN_FRESH = "guidesk:admin-fresh";

/**
 * Admin requests (spec 027 research R2, SEC-27): the staff flag is read from the database on each
 * request, so a revoked role ends access at once; everyone else gets not found. Staff need a
 * passkey sign-in or confirmation within 12 hours, and `@AdminFresh()` routes one within 10
 * minutes.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly assurance: AssuranceService,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const auth = request.auth;
    if (!auth) throw new ApiProblem(404, "not_found");
    const [row] = await this.handle.db
      .select({ isStaff: user.isStaff })
      .from(user)
      .where(eq(user.id, auth.user.id))
      .limit(1);
    if (row?.isStaff !== true) throw new ApiProblem(404, "not_found");

    const fresh = this.reflector.getAllAndOverride<boolean>(ADMIN_FRESH, [
      context.getHandler(),
      context.getClass(),
    ]);
    const { strongAuthAt, method } = await this.assurance.get(auth.session.id);
    if (isStaffPasskeyRecent(method, strongAuthAt) && (!fresh || isStepUpFresh(strongAuthAt))) {
      return true;
    }
    const { hasPasskey } = await this.assurance.factors(auth.user.id);
    if (!hasPasskey) {
      throw new ApiProblem(403, "passkey_required", "Add a passkey to use the admin portal.");
    }
    throw new ApiProblem(403, "step_up_required", "Confirm it's you with your passkey.", {
      methods: ["passkey"],
    });
  }
}

/** Every admin controller: staff only, with a recent passkey. */
export const AdminRoute = () => applyDecorators(UseGuards(AdminGuard));

/** An admin action that also needs a passkey confirmation in the last 10 minutes. */
export const AdminFresh = () => SetMetadata(ADMIN_FRESH, true);
