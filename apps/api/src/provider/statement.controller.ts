import { Controller, Get, Header, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  providerStatementQuerySchema,
  type ProviderStatement,
  type ProviderStatementMonths,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { ProviderAction } from "./access.guard.js";
import { providerCaller } from "./caller.js";
import { ProviderStatementService } from "./statement.service.js";

/** Estado de cuenta (spec 029 US6, contracts/provider-api.md). Money figures are never cached. */
@Controller("v1/provider/businesses/:businessId")
export class ProviderStatementController {
  constructor(private readonly statements: ProviderStatementService) {}

  @Get("statement")
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  statement(
    @Req() request: FastifyRequest,
    @Query(new ZodValidationPipe(providerStatementQuerySchema)) query: { month?: string },
  ): Promise<ProviderStatement> {
    return this.statements.statement(providerCaller(request), query.month);
  }

  @Get("statement/months")
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  months(@Req() request: FastifyRequest): Promise<ProviderStatementMonths> {
    return this.statements.months(providerCaller(request));
  }
}
