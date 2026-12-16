import { Inject, Injectable } from "@nestjs/common";
import type {
  AccountDetail,
  AccountList,
  AccountsQuery,
  DemoAccountResult,
} from "@guidesk/contracts";
import {
  accountDetail,
  addTopUp,
  correctTopUp,
  listAccounts,
  PlanAdminError,
  setPlans,
  type DbHandle,
  type SetPlansInput,
} from "@guidesk/db";
import type { ObjectStoragePort } from "@guidesk/integrations";
import type { Vault } from "@guidesk/vault";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { DB_HANDLE } from "../database/database.module.js";
import { assertDemoAllowed, DemoSeedError, seedDemo } from "../demo/seed.js";
import { VAULT } from "../integrations/integrations.module.js";
import { JobQueueService } from "../jobs/job-queue.service.js";
import { OBJECT_STORAGE } from "../uploads/storage.provider.js";
import type { StaffCaller } from "./businesses.service.js";

/** Whether this stage may create demo accounts (feature 014 AC-SEC-001, spec 027 FR-035). */
export function demoAllowedOn(config: Pick<ApiConfig, "NODE_ENV" | "STAGE">): boolean {
  try {
    assertDemoAllowed({ NODE_ENV: config.NODE_ENV, STAGE: config.STAGE });
    return true;
  } catch {
    return false;
  }
}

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
 * Host accounts from the admin portal (spec 027 US6, FR-030 to FR-035): the list, one account,
 * the houses' plans and the account's plan settings (spec 034a), top-ups, and demo accounts. On the owner handle: staff are not members
 * of the workspaces, and every change writes its admin record in its own transaction.
 */
@Injectable()
export class AccountsService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(VAULT) private readonly vault: Vault,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStoragePort,
    private readonly jobs: JobQueueService,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  list(query: AccountsQuery): Promise<AccountList> {
    return listAccounts(this.handle.db, {
      q: query.q,
      page: query.page,
      includeDemo: query.includeDemo === "true",
      cardFailed: query.status === "card_failed",
    });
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

  /** The demo workspace of feature 014, for an account with a verified email; never on production. */
  async createDemo(caller: StaffCaller, email: string): Promise<DemoAccountResult> {
    if (!demoAllowedOn(this.config)) {
      throw new ApiProblem(403, "demo_not_allowed", "Demo accounts are never made on production.");
    }
    try {
      const result = await seedDemo(
        { db: this.handle.db, vault: this.vault, storage: this.storage, jobs: this.jobs },
        { email, guideUrl: this.config.GUIDE_URL, staffUserId: caller.userId },
      );
      return {
        workspaceId: result.workspaceId,
        workspaceName: result.workspaceName,
        guides: result.properties.map((property) => ({
          name: property.name,
          url: property.guideUrl,
        })),
      };
    } catch (error) {
      if (error instanceof DemoSeedError) {
        if (error.code === "unknown_account") {
          throw new ApiProblem(404, "unknown_account", "No account uses that email.");
        }
        if (error.code === "unverified_account") {
          throw new ApiProblem(422, "unverified_account", "That account's email is not verified.");
        }
        if (error.code === "demo_exists") {
          throw new ApiProblem(409, "demo_exists", "That account already has a demo workspace.");
        }
        throw new ApiProblem(403, "demo_not_allowed");
      }
      throw error;
    }
  }
}
