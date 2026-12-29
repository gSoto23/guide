import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  accountsQuerySchema,
  adminSettingsSchema,
  billingStartSchema,
  chargeActionSchema,
  planChangeSchema,
  staffGuideQuerySchema,
  topUpCorrectionSchema,
  topUpSchema,
  type AccountDetail,
  type AccountHouseSheet,
  type AccountList,
  type AccountsQuery,
  type AdminSettings,
  type BillingStart,
  type BillingStartBody,
  type PlanChangeBody,
  type StaffGuideQuery,
  type StaffGuideView,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AccountsService } from "./accounts.service.js";
import { AdminRoute, AdminStepUp } from "./admin.guard.js";
import { staffCaller } from "./caller.js";
import { ChargesService } from "./charges.service.js";
import { IdParam } from "./params.js";
import { SettingsService } from "./settings.service.js";
import { Idempotent } from "../common/idempotency.interceptor.js";

/**
 * Host accounts and the network's settings (spec 027 US6, contracts/api.md «Accounts», «Settings»):
 * /api/v1/admin/accounts and /api/v1/admin/settings; the plans' charges and when charging starts
 * (spec 034b US5). Every write here touches money or access, so each needs a passkey confirmation in the
 * last 10 minutes (`AdminStepUp`, on each method so it runs after the class's `AdminGuard`).
 */
@Controller("v1/admin")
@AdminRoute()
export class AccountsController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly charges: ChargesService,
    private readonly settings: SettingsService,
  ) {}

  @Get("accounts")
  list(
    @Query(new ZodValidationPipe(accountsQuerySchema)) query: AccountsQuery,
  ): Promise<AccountList> {
    return this.accounts.list(query);
  }

  @Get("accounts/:workspaceId")
  detail(@IdParam("workspaceId") workspaceId: string): Promise<AccountDetail> {
    return this.accounts.detail(workspaceId);
  }

  /** Spec 046 FR-B02: one house, read-only; counts and channel names only. */
  @Get("accounts/:workspaceId/properties/:propertyId")
  house(
    @IdParam("workspaceId") workspaceId: string,
    @IdParam("propertyId") propertyId: string,
  ): Promise<AccountHouseSheet> {
    return this.accounts.house(workspaceId, propertyId);
  }

  /**
   * Spec 047 FR-A02 to FR-A07: one house's published guide, read-only, as guests with a stay link
   * read it but without the hidden values. No reason or passkey confirmation: the content is what
   * every guest gets. Each read writes a `guide.viewed` record.
   */
  @Get("accounts/:workspaceId/properties/:propertyId/guide")
  @Header("Cache-Control", "no-store")
  guide(
    @Req() request: FastifyRequest,
    @IdParam("workspaceId") workspaceId: string,
    @IdParam("propertyId") propertyId: string,
    @Query(new ZodValidationPipe(staffGuideQuerySchema)) query: StaffGuideQuery,
  ): Promise<StaffGuideView> {
    return this.accounts.guide(staffCaller(request), workspaceId, propertyId, query.lang);
  }

  @Put("accounts/:workspaceId/plan")
  @AdminStepUp()
  setPlans(
    @Req() request: FastifyRequest,
    @IdParam("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(planChangeSchema)) body: PlanChangeBody,
  ): Promise<AccountDetail> {
    return this.accounts.setPlans(staffCaller(request), workspaceId, body);
  }

  @Post("accounts/:workspaceId/top-ups")
  @AdminStepUp()
  @Idempotent()
  addTopUp(
    @Req() request: FastifyRequest,
    @IdParam("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(topUpSchema)) body: { replies: number; note: string },
  ): Promise<AccountDetail> {
    return this.accounts.addTopUp(staffCaller(request), workspaceId, body);
  }

  @Patch("accounts/:workspaceId/top-ups/:topUpId")
  @AdminStepUp()
  correctTopUp(
    @Req() request: FastifyRequest,
    @IdParam("workspaceId") workspaceId: string,
    @IdParam("topUpId") topUpId: string,
    @Body(new ZodValidationPipe(topUpCorrectionSchema)) body: { remaining: number; note: string },
  ): Promise<AccountDetail> {
    return this.accounts.correctTopUp(staffCaller(request), workspaceId, topUpId, body);
  }

  /** Spec 034b FR-023: an unpaid month is tried again now, with the card on file. */
  @Post("accounts/:workspaceId/charges/:chargeId/retry")
  @AdminStepUp()
  @HttpCode(200)
  retryCharge(
    @Req() request: FastifyRequest,
    @IdParam("workspaceId") workspaceId: string,
    @IdParam("chargeId") chargeId: string,
    @Body(new ZodValidationPipe(chargeActionSchema)) body: { note: string },
  ): Promise<AccountDetail> {
    return this.charges.retry(staffCaller(request), workspaceId, chargeId, body.note);
  }

  @Post("accounts/:workspaceId/charges/:chargeId/waive")
  @AdminStepUp()
  @HttpCode(200)
  waiveCharge(
    @Req() request: FastifyRequest,
    @IdParam("workspaceId") workspaceId: string,
    @IdParam("chargeId") chargeId: string,
    @Body(new ZodValidationPipe(chargeActionSchema)) body: { note: string },
  ): Promise<AccountDetail> {
    return this.charges.waive(staffCaller(request), workspaceId, chargeId, body.note);
  }

  /** When Guidesk starts to charge for plans (spec 034b B1). */
  @Get("billing-start")
  getBillingStart(): Promise<BillingStart> {
    return this.settings.billingStart();
  }

  @Put("billing-start")
  @AdminStepUp()
  setBillingStart(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(billingStartSchema)) body: BillingStartBody,
  ): Promise<BillingStart> {
    return this.settings.setBillingStart(staffCaller(request), body);
  }

  @Get("settings")
  getSettings(): Promise<AdminSettings> {
    return this.settings.get();
  }

  @Put("settings")
  @AdminStepUp()
  updateSettings(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(adminSettingsSchema)) body: AdminSettings,
  ): Promise<AdminSettings> {
    return this.settings.update(staffCaller(request), body);
  }
}
