import { Body, Controller, Delete, HttpCode, Param, Post, Put, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  buyReplyPacksSchema,
  setPropertyPlanSchema,
  startCardSaveSchema,
  type BuyReplyPacksBody,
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
import { ReplyPacksService } from "./reply-packs.service.js";

/** Only the owner, signed in again within 10 minutes (spec 034b FR-003, FR-009). */
const BILLING = { capability: "workspace.billing", stepUp: true } as const;

/** The account's card, its houses' plans (contracts/billing-api.md) and reply packs (spec 039). */
@Controller("v1/workspaces/:workspaceId")
export class BillingController {
  constructor(
    private readonly cards: CardsService,
    private readonly plans: OwnerPlansService,
    private readonly packs: ReplyPacksService,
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

  /** Simulated until a real charge exists: 409 `packs_unavailable` on any other gateway. */
  @Post("billing/reply-packs")
  @WorkspaceAction(BILLING)
  buyReplyPacks(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(buyReplyPacksSchema)) body: BuyReplyPacksBody,
  ): Promise<PlanSummary> {
    return this.packs.buy(callerOf(request), workspaceId, body.packs);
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
