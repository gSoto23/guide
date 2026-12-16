import { Body, Controller, Delete, HttpCode, Param, Post, Put, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  setPropertyPlanSchema,
  startCardSaveSchema,
  type CardSaveStart,
  type PlanSummary,
  type SetPropertyPlanBody,
  type StartCardSaveBody,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { callerOf } from "../properties/properties.controller.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { CardsService } from "./cards.service.js";
import { OwnerPlansService } from "./owner-plans.service.js";

/** Only the owner, signed in again within 10 minutes (spec 034b FR-003, FR-009). */
const BILLING = { capability: "workspace.billing", stepUp: true } as const;

/** The account's card and its houses' plans (contracts/billing-api.md). */
@Controller("v1/workspaces/:workspaceId")
export class BillingController {
  constructor(
    private readonly cards: CardsService,
    private readonly plans: OwnerPlansService,
  ) {}

  @Post("billing/card-saves")
  @WorkspaceAction(BILLING)
  startCardSave(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(startCardSaveSchema)) body: StartCardSaveBody,
  ): Promise<CardSaveStart> {
    return this.cards.start(callerOf(request).userId, workspaceId, body.locale);
  }

  @Delete("billing/card")
  @HttpCode(204)
  @WorkspaceAction(BILLING)
  removeCard(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
  ): Promise<void> {
    return this.cards.remove(callerOf(request).userId, workspaceId);
  }

  @Put("properties/:propertyId/plan")
  @WorkspaceAction(BILLING)
  setPlan(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(setPropertyPlanSchema)) body: SetPropertyPlanBody,
  ): Promise<PlanSummary> {
    return this.plans.setPlan(callerOf(request), workspaceId, propertyId, body.plan);
  }
}
