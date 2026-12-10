import { Body, Controller, Get, Header, Post, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  providerValidateSchema,
  type ProviderValidateBody,
  type ProviderValidationView,
} from "@guidesk/contracts";
import { IdParam } from "../admin/params.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { ProviderAction } from "./access.guard.js";
import { providerCaller } from "./caller.js";
import { ProviderValidationsService } from "./validations.service.js";

/** Validar (spec 029 US2, contracts/provider-api.md). */
@Controller("v1/provider/businesses/:businessId/validations")
export class ProviderValidationsController {
  constructor(private readonly validations: ProviderValidationsService) {}

  @Post()
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  validate(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(providerValidateSchema)) body: ProviderValidateBody,
  ): Promise<ProviderValidationView> {
    return this.validations.validate(providerCaller(request), body.code);
  }

  @Get(":validationId")
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  read(
    @Req() request: FastifyRequest,
    @IdParam("validationId") validationId: string,
  ): Promise<ProviderValidationView> {
    return this.validations.read(providerCaller(request), validationId);
  }
}
