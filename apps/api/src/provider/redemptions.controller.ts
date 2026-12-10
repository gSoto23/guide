import { Body, Controller, Get, Header, HttpCode, Post, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  providerRedemptionSchema,
  providerSouvenirsQuerySchema,
  type ProviderRedemptionBody,
  type ProviderRedemptionResult,
  type ProviderSouvenirs,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { ProviderAction } from "./access.guard.js";
import { providerCaller } from "./caller.js";
import { ProviderRedemptionsService } from "./redemptions.service.js";

/** The shop's catalog and redemptions (spec 029 US5, contracts/provider-api.md). Never cached. */
@Controller("v1/provider/businesses/:businessId")
export class ProviderRedemptionsController {
  constructor(private readonly redemptions: ProviderRedemptionsService) {}

  @Get("souvenirs")
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  catalog(
    @Req() request: FastifyRequest,
    @Query(new ZodValidationPipe(providerSouvenirsQuerySchema)) query: { validationId: string },
  ): Promise<ProviderSouvenirs> {
    return this.redemptions.catalog(providerCaller(request), query.validationId);
  }

  @Post("redemptions")
  @HttpCode(201)
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  redeem(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(providerRedemptionSchema)) body: ProviderRedemptionBody,
  ): Promise<ProviderRedemptionResult> {
    return this.redemptions.redeem(providerCaller(request), body);
  }
}
