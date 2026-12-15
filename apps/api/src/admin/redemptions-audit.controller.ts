import { Body, Controller, Get, Header, HttpCode, Post, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  auditRedemptionsQuerySchema,
  redemptionReversalSchema,
  type AuditPage,
  type AuditRedemptionDetail,
  type AuditRedemptionRow,
  type RedemptionReversalInput,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute, AdminStepUp } from "./admin.guard.js";
import { staffCaller } from "./caller.js";
import { IdParam } from "./params.js";
import { RedemptionsAuditService } from "./redemptions-audit.service.js";
import { StaffChangesService } from "./staff-changes.service.js";

/** «Canjes» in «Todas las compras» and «Revertir canje» (A4, spec 033b US2): staff only. */
@Controller("v1/admin")
@AdminRoute()
export class RedemptionsAuditController {
  constructor(
    private readonly redemptions: RedemptionsAuditService,
    private readonly changes: StaffChangesService,
  ) {}

  @Get("redemptions")
  @Header("Cache-Control", "no-store")
  list(
    @Query(new ZodValidationPipe(auditRedemptionsQuerySchema))
    query: {
      month?: string;
      businessId?: string;
      codeId?: string;
      page?: number;
      includeDemo?: "true" | "false";
    },
  ): Promise<AuditPage<AuditRedemptionRow>> {
    return this.redemptions.list({
      month: query.month,
      businessId: query.businessId,
      codeId: query.codeId,
      page: query.page ?? 1,
      includeDemo: query.includeDemo === "true",
    });
  }

  @Get("redemptions/:redemptionId")
  @Header("Cache-Control", "no-store")
  detail(@IdParam("redemptionId") redemptionId: string): Promise<AuditRedemptionDetail> {
    return this.redemptions.detail(redemptionId);
  }

  @Post("redemptions/:redemptionId/reverse")
  @AdminStepUp()
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  reverse(
    @Req() request: FastifyRequest,
    @IdParam("redemptionId") redemptionId: string,
    @Body(new ZodValidationPipe(redemptionReversalSchema)) body: RedemptionReversalInput,
  ): Promise<AuditRedemptionDetail> {
    return this.changes.reverse(staffCaller(request), redemptionId, body.reason);
  }
}
