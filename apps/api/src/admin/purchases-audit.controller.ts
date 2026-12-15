import { Body, Controller, Get, Header, HttpCode, Post, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  auditPurchasesQuerySchema,
  codeLookupSchema,
  purchaseReviewSchema,
  type AuditPage,
  type AuditPurchaseDetail,
  type AuditPurchaseRow,
  type CodeLookup,
  type CodeLookupInput,
  type PurchaseReviewInput,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute } from "./admin.guard.js";
import { staffCaller } from "./caller.js";
import { IdParam } from "./params.js";
import { PurchasesAuditService } from "./purchases-audit.service.js";

/** «Facturas por revisar» and «Todas las compras» (A4, spec 033 US3 and US5): staff only. */
@Controller("v1/admin")
@AdminRoute()
export class PurchasesAuditController {
  constructor(private readonly purchases: PurchasesAuditService) {}

  @Get("purchases")
  @Header("Cache-Control", "no-store")
  list(
    @Query(new ZodValidationPipe(auditPurchasesQuerySchema))
    query: {
      tab: "invoices" | "all";
      month?: string;
      businessId?: string;
      codeId?: string;
      page?: number;
      includeDemo?: "true" | "false";
    },
  ): Promise<AuditPage<AuditPurchaseRow>> {
    return this.purchases.list({
      tab: query.tab,
      month: query.month,
      businessId: query.businessId,
      codeId: query.codeId,
      page: query.page ?? 1,
      includeDemo: query.includeDemo === "true",
    });
  }

  @Get("purchases/:purchaseId")
  @Header("Cache-Control", "no-store")
  detail(@IdParam("purchaseId") purchaseId: string): Promise<AuditPurchaseDetail> {
    return this.purchases.detail(purchaseId);
  }

  @Post("purchases/:purchaseId/review")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  review(
    @Req() request: FastifyRequest,
    @IdParam("purchaseId") purchaseId: string,
    @Body(new ZodValidationPipe(purchaseReviewSchema)) body: PurchaseReviewInput,
  ): Promise<AuditPurchaseDetail> {
    return this.purchases.review(staffCaller(request), purchaseId, body);
  }

  @Post("codes/lookup")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  lookup(
    @Body(new ZodValidationPipe(codeLookupSchema)) body: CodeLookupInput,
  ): Promise<CodeLookup> {
    return this.purchases.lookup(body.code);
  }
}
