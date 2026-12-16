import { Injectable } from "@nestjs/common";
import {
  can,
  FREE_PROPERTY_LIMIT,
  isPaidPlan,
  newPropertyPlans,
  type Plan,
  type Role,
} from "@guidesk/domain";
import { cardOnFile, lockPropertySlots, type PropertySlots, type Transaction } from "@guidesk/db";
import { ApiProblem } from "../common/problem.js";

/**
 * The Free limit on every creation and restore path (spec 034a FR-002, FR-003; spec 003 FR-047,
 * research R12). It locks the workspace row inside the caller's transaction, so the count and the
 * write that follows are atomic and parallel requests cannot take the same Free place; the
 * `property_free_limit` trigger checks again at commit.
 */
@Injectable()
export class PropertyLimitService {
  /**
   * The plans of `count` new houses, in order: Free while there is room, then the account's plan
   * for extra houses. With `capped`, an import takes what fits and only fails when nothing fits.
   */
  async withCreationSlot(
    tx: Transaction,
    workspaceId: string,
    count: number,
    options: { capped?: boolean } = {},
  ): Promise<Plan[]> {
    const slots = await this.lock(tx, workspaceId);
    const plans = newPropertyPlans(slots.freeActive, slots.extraPlan, count);
    if (plans.length === 0 || (!options.capped && plans.length < count)) {
      throw limitReached(slots);
    }
    return plans;
  }

  /**
   * The plan the owner picked for a new house (spec 034b FR-007, FR-008): a paid one needs a card,
   * a Free one a Free place. The `property_plan_guard` trigger checks the same at the insert.
   */
  async withChosenPlan(
    tx: Transaction,
    caller: { role: Role },
    workspaceId: string,
    plan: Plan,
  ): Promise<Plan> {
    if (!can(caller.role, "workspace.billing")) throw new ApiProblem(403, "forbidden");
    const slots = await this.lock(tx, workspaceId);
    if (plan === "free" && slots.freeActive >= FREE_PROPERTY_LIMIT) throw limitReached(slots);
    if (isPaidPlan(plan) && !(await cardOnFile(tx, workspaceId))) {
      throw new ApiProblem(409, "card_required");
    }
    return plan;
  }

  /** A removed house comes back on its own plan; a Free one needs a Free place (FR-003). */
  async withRestoreSlot(tx: Transaction, workspaceId: string, plan: Plan): Promise<void> {
    const slots = await this.lock(tx, workspaceId);
    if (plan === "free" && slots.freeActive >= FREE_PROPERTY_LIMIT) throw limitReached(slots);
  }

  private async lock(tx: Transaction, workspaceId: string): Promise<PropertySlots> {
    const slots = await lockPropertySlots(tx, workspaceId);
    if (!slots) throw new ApiProblem(404, "not_found");
    if (slots.workspaceStatus === "pending_deletion") {
      throw new ApiProblem(409, "workspace_pending_deletion");
    }
    return slots;
  }
}

/** `limit` and `used` are about Free houses, the only ones with a limit. */
function limitReached(slots: PropertySlots): ApiProblem {
  return new ApiProblem(409, "plan_limit_reached", undefined, {
    details: { limit: FREE_PROPERTY_LIMIT, used: slots.freeActive },
  });
}
