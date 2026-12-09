import { Body, Controller, Get, Patch, Post, Put, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  accountsQuerySchema,
  adminSettingsSchema,
  demoAccountSchema,
  planChangeSchema,
  topUpCorrectionSchema,
  topUpSchema,
  type AccountDetail,
  type AccountList,
  type AdminSettings,
  type DemoAccountResult,
} from "@guidesk/contracts";
import type { CustomLimits } from "@guidesk/db";
import type { Plan } from "@guidesk/domain";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AccountsService } from "./accounts.service.js";
import { AdminRoute } from "./admin.guard.js";
import { staffCaller } from "./businesses.controller.js";
import { IdParam } from "./params.js";
import { SettingsService } from "./settings.service.js";
import { Idempotent } from "../common/idempotency.interceptor.js";

/**
 * Host accounts and the network's settings (spec 027 US6, contracts/api.md «Accounts», «Settings»):
 * /api/v1/admin/accounts and /api/v1/admin/settings.
 */
@Controller("v1/admin")
@AdminRoute()
export class AccountsController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly settings: SettingsService,
  ) {}

  @Get("accounts")
  list(
    @Query(new ZodValidationPipe(accountsQuerySchema)) query: { q: string; page: number },
  ): Promise<AccountList> {
    return this.accounts.list(query.q, query.page);
  }

  @Post("accounts/demo")
  @Idempotent()
  createDemo(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(demoAccountSchema)) body: { email: string },
  ): Promise<DemoAccountResult> {
    return this.accounts.createDemo(staffCaller(request), body.email);
  }

  @Get("accounts/:workspaceId")
  detail(@IdParam("workspaceId") workspaceId: string): Promise<AccountDetail> {
    return this.accounts.detail(workspaceId);
  }

  @Put("accounts/:workspaceId/plan")
  setPlan(
    @Req() request: FastifyRequest,
    @IdParam("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(planChangeSchema))
    body: {
      plan: Plan;
      custom: CustomLimits;
      note: string;
      expected: { plan: Plan; custom: CustomLimits };
    },
  ): Promise<AccountDetail> {
    return this.accounts.setPlan(staffCaller(request), workspaceId, body);
  }

  @Post("accounts/:workspaceId/top-ups")
  @Idempotent()
  addTopUp(
    @Req() request: FastifyRequest,
    @IdParam("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(topUpSchema)) body: { replies: number; note: string },
  ): Promise<AccountDetail> {
    return this.accounts.addTopUp(staffCaller(request), workspaceId, body);
  }

  @Patch("accounts/:workspaceId/top-ups/:topUpId")
  correctTopUp(
    @Req() request: FastifyRequest,
    @IdParam("workspaceId") workspaceId: string,
    @IdParam("topUpId") topUpId: string,
    @Body(new ZodValidationPipe(topUpCorrectionSchema)) body: { remaining: number; note: string },
  ): Promise<AccountDetail> {
    return this.accounts.correctTopUp(staffCaller(request), workspaceId, topUpId, body);
  }

  @Get("settings")
  getSettings(): Promise<AdminSettings> {
    return this.settings.get();
  }

  @Put("settings")
  updateSettings(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(adminSettingsSchema)) body: AdminSettings,
  ): Promise<AdminSettings> {
    return this.settings.update(staffCaller(request), body);
  }
}
