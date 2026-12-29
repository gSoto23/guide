import { Body, Controller, Get, HttpCode, Post, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  supportEntrySchema,
  type SupportAccessView,
  type SupportEntryBody,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute, AdminStepUp } from "./admin.guard.js";
import { staffCaller } from "./caller.js";
import { IdParam } from "./params.js";
import { SupportAccessService } from "./support-access.service.js";

/**
 * Support access (spec 046 part C, FR-C02 to FR-C05): /api/v1/admin/accounts/{workspaceId}/
 * support-access enters an account with a passkey confirmation of the last 10 minutes, used up by
 * that entry, and a reason; /api/v1/admin/support-access reads and ends the caller's access.
 */
@Controller("v1/admin")
@AdminRoute()
export class SupportAccessController {
  constructor(private readonly support: SupportAccessService) {}

  @Post("accounts/:workspaceId/support-access")
  @AdminStepUp()
  @HttpCode(201)
  open(
    @Req() request: FastifyRequest,
    @IdParam("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(supportEntrySchema)) body: SupportEntryBody,
  ): Promise<SupportAccessView> {
    return this.support.open(staffCaller(request), workspaceId, body.reason);
  }

  @Get("support-access")
  async current(@Req() request: FastifyRequest): Promise<{ access: SupportAccessView | null }> {
    return { access: await this.support.current(staffCaller(request).userId) };
  }

  @Post("support-access/exit")
  @HttpCode(204)
  async exit(@Req() request: FastifyRequest): Promise<void> {
    await this.support.exit(staffCaller(request));
  }
}
