import { Inject, Injectable } from "@nestjs/common";
import type { AccountDetail, AccountList, AccountsQuery } from "@guidesk/contracts";
import {
  accountCounts,
  accountDetail,
  addTopUp,
  correctTopUp,
  listAccounts,
  PlanAdminError,
  setPlans,
  type DbHandle,
  type SetPlansInput,
} from "@guidesk/db";
import { ApiProblem } from "../common/problem.js";
import { DB_HANDLE } from "../database/database.module.js";
import type { StaffCaller } from "./businesses.service.js";

function problemOf(error: unknown): never {
  if (error instanceof PlanAdminError) {
    if (error.code === "not_found") throw new ApiProblem(404, "not_found");
    if (error.code === "plan_changed") {
      throw new ApiProblem(409, "plan_changed", "The plan changed since you opened the account.");
    }
    if (error.code === "free_limit_reached") {
      throw new ApiProblem(409, "free_limit_reached", "An account holds at most 2 Free houses.");
    }
    if (error.code === "not_lower") {
      throw new ApiProblem(422, "validation_failed", error.message, {
        fields: { remaining: ["not_lower"] },
      });
    }
    throw new ApiProblem(422, "validation_failed", error.message);
  }
  throw error;
}

/**
 * Host accounts from the admin portal (spec 027 US6, FR-030 to FR-034): the list, one account,
 * the houses' plans and the account's plan settings (spec 034a), and top-ups. On the owner handle:
 * staff are not members of the workspaces, and every change writes its admin record in its own
 * transaction.
 */
@Injectable()
export class AccountsService {
  constructor(@Inject(DB_HANDLE) private readonly handle: DbHandle) {}

  async list(query: AccountsQuery): Promise<AccountList> {
    const page = await listAccounts(this.handle.db, {
      q: query.q,
      page: query.page,
      status: query.status,
    });
    // Spec 039 (drawing 08): the chips count the search's matches whatever filter is chosen.
    const counts = await accountCounts(this.handle.db, { q: query.q });
    return {
      ...page,
      counts: { all: counts.accounts, cardFailed: counts.cardFailed, atCap: counts.atCap },
    };
  }

  async detail(workspaceId: string): Promise<AccountDetail> {
    const found = await accountDetail(this.handle.db, workspaceId);
    if (!found) throw new ApiProblem(404, "not_found");
    return found;
  }

  async setPlans(
    caller: StaffCaller,
    workspaceId: string,
    body: Omit<SetPlansInput, "workspaceId" | "houses"> & {
      properties: SetPlansInput["houses"];
    },
  ): Promise<AccountDetail> {
    const { properties: houses, ...settings } = body;
    await setPlans(this.handle.db, caller, { workspaceId, houses, ...settings }).catch(problemOf);
    return this.detail(workspaceId);
  }

  async addTopUp(
    caller: StaffCaller,
    workspaceId: string,
    body: { replies: number; note: string },
  ): Promise<AccountDetail> {
    await addTopUp(this.handle.db, caller, { workspaceId, ...body }).catch(problemOf);
    return this.detail(workspaceId);
  }

  async correctTopUp(
    caller: StaffCaller,
    workspaceId: string,
    topUpId: string,
    body: { remaining: number; note: string },
  ): Promise<AccountDetail> {
    await correctTopUp(this.handle.db, caller, { workspaceId, topUpId, ...body }).catch(problemOf);
    return this.detail(workspaceId);
  }
}
