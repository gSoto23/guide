import { Body, Controller, Get, Header, Param, Put, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  earningsQuerySchema,
  payoutDetailsInputSchema,
  type HostEarnings,
  type PayoutDetailsInput,
  type PayoutDetailsRecord,
  type PayoutDetailsSummary,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { callerOf } from "../properties/properties.controller.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { EarningsService } from "./earnings.service.js";
import { PayoutDetailsService } from "./payout-details.service.js";

/** Owners and admins only (plan §7.1); an invitado gets 403 and anyone outside the workspace 404. */
const EARNINGS = { capability: "earnings.manage" } as const;

/** /api/v1/workspaces/{workspaceId}/earnings (spec 031 US3, contracts/money-api.md). */
@Controller("v1/workspaces/:workspaceId/earnings")
export class EarningsController {
  constructor(private readonly earnings: EarningsService) {}

  @Get()
  @WorkspaceAction(EARNINGS)
  @Header("Cache-Control", "no-store")
  read(
    @Param("workspaceId") workspaceId: string,
    @Query(new ZodValidationPipe(earningsQuerySchema)) query: { month?: string },
  ): Promise<HostEarnings> {
    return this.earnings.read(workspaceId, query.month);
  }
}

/**
 * /api/v1/workspaces/{workspaceId}/payout-details (spec 031 US4): saving needs a sign-in check in
 * the last 10 minutes (FR-028); the answer is the masked hint, never the number.
 */
@Controller("v1/workspaces/:workspaceId/payout-details")
export class PayoutDetailsController {
  constructor(private readonly details: PayoutDetailsService) {}

  @Get()
  @WorkspaceAction(EARNINGS)
  @Header("Cache-Control", "no-store")
  read(@Param("workspaceId") workspaceId: string): Promise<PayoutDetailsRecord | null> {
    return this.details.read(workspaceId);
  }

  @Put()
  @WorkspaceAction({ ...EARNINGS, stepUp: true })
  @Header("Cache-Control", "no-store")
  save(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(payoutDetailsInputSchema)) body: PayoutDetailsInput,
  ): Promise<PayoutDetailsSummary> {
    return this.details.save(callerOf(request), workspaceId, body);
  }
}
