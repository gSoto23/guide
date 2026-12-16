import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { PlanSummary } from "@guidesk/contracts";
import { FREE_PROPERTY_LIMIT, type Plan, type Role } from "@guidesk/domain";
import { assertUuid } from "../common/ids.js";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { PlansService } from "../plans/plans.service.js";

/**
 * The owner changes a house's plan (spec 034b US2). The database function checks the role, the card
 * and the Free limit under the account's lock; this maps its refusals and answers the new summary.
 */
@Injectable()
export class OwnerPlansService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly plans: PlansService,
  ) {}

  async setPlan(
    caller: { role: Role },
    workspaceId: string,
    propertyId: string,
    plan: Plan,
  ): Promise<PlanSummary> {
    assertUuid(propertyId);
    try {
      await this.requestDb
        .current()
        .execute(sql`SELECT owner_set_property_plan(${workspaceId}, ${propertyId}, ${plan})`);
    } catch (error) {
      throw refusalOf(error) ?? error;
    }
    return this.plans.summary(workspaceId, caller.role);
  }
}

function refusalOf(error: unknown): ApiProblem | null {
  const code =
    (error as { cause?: { code?: string } }).cause?.code ?? (error as { code?: string }).code;
  switch (code) {
    case "GD402":
      return new ApiProblem(409, "card_required");
    case "GD403":
      return new ApiProblem(403, "forbidden");
    case "GD404":
      return new ApiProblem(404, "not_found");
    case "GD409":
      return new ApiProblem(409, "plan_limit_reached", undefined, {
        details: { limit: FREE_PROPERTY_LIMIT, used: FREE_PROPERTY_LIMIT },
      });
    default:
      return null;
  }
}
