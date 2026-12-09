import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UseGuards,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { isStaffPasskeyRecent, isStepUpFresh } from "@guidesk/domain";
import { user, type DbHandle } from "@guidesk/db";
import { AssuranceService } from "../auth/assurance.service.js";
import { ApiProblem } from "../common/problem.js";
import { DB_HANDLE } from "../database/database.module.js";

/**
 * Admin requests (spec 027 research R2, SEC-27): the staff flag is read from the database on each
 * request, so a revoked role ends access at once; everyone else gets not found. Staff need a
 * passkey sign-in or confirmation within 12 hours. Writes on money and access ask again
 * (`AdminStepUp`); «Sacar de la red» also needs one within 10 minutes, which its service checks
 * since only the request body says the business goes out.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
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

    const { strongAuthAt, method } = await this.assurance.get(auth.session.id);
    if (isStaffPasskeyRecent(method, strongAuthAt)) return true;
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

/** The passkey confirmation a money or access write needs (standards A-03, SEC-27). */
export async function requireFreshPasskey(
  assurance: AssuranceService,
  sessionId: string,
): Promise<void> {
  const { strongAuthAt } = await assurance.get(sessionId);
  if (isStepUpFresh(strongAuthAt)) return;
  throw new ApiProblem(403, "step_up_required", "Confirm it's you with your passkey.", {
    methods: ["passkey"],
  });
}

/**
 * Writes on money and access (founder decision of 2026-12-09 on standards A-03): offers and
 * commissions, plans and limits, top-ups and corrections, business accesses, the AI-help cap and
 * demo accounts need a passkey confirmation in the last 10 minutes. It runs after `AdminGuard`,
 * which already checked that the session's last confirmation was a passkey, and before the
 * idempotency interceptor, so a refused request keeps its key.
 */
@Injectable()
export class AdminStepUpGuard implements CanActivate {
  constructor(private readonly assurance: AssuranceService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const auth = context.switchToHttp().getRequest<FastifyRequest>().auth;
    if (!auth) throw new ApiProblem(404, "not_found");
    await requireFreshPasskey(this.assurance, auth.session.id);
    return true;
  }
}

/** A money or access write: a passkey confirmation in the last 10 minutes. */
export const AdminStepUp = () => applyDecorators(UseGuards(AdminStepUpGuard));
