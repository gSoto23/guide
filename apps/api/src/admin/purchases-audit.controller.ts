import { Body, Controller, Get, Header, HttpCode, Post, Query, Req, Res } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  auditPurchasesExportQuerySchema,
  auditPurchasesQuerySchema,
  codeLookupSchema,
  purchaseCancellationSchema,
  purchaseCorrectionSchema,
  purchaseReviewSchema,
  type AuditPage,
  type AuditPurchaseDetail,
  type AuditPurchaseRow,
  type CodeLookup,
  type CodeLookupInput,
  type PurchaseCancellationInput,
  type PurchaseCorrectionInput,
  type PurchaseReviewInput,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute, AdminStepUp } from "./admin.guard.js";
import { staffCaller } from "./caller.js";
import { IdParam } from "./params.js";
import { PurchasesAuditService } from "./purchases-audit.service.js";
import { StaffChangesService } from "./staff-changes.service.js";

/**
 * «Facturas por revisar» and «Todas las compras» (A4, spec 033 US3 and US5), and staff's
 * corrections and cancellations (spec 033b US1, US3): staff only.
 */
@Controller("v1/admin")
@AdminRoute()
export class PurchasesAuditController {
  constructor(
    private readonly purchases: PurchasesAuditService,
    private readonly changes: StaffChangesService,
  ) {}

  @Get("purchases")
  @Header("Cache-Control", "no-store")
  list(
    @Query(new ZodValidationPipe(auditPurchasesQuerySchema))
    query: {
      tab: "invoices" | "all";
      month?: string;
      businessId?: string;
      codeId?: string;
      photo?: "none";
      page?: number;
    },
  ): Promise<AuditPage<AuditPurchaseRow>> {
    return this.purchases.list({
      tab: query.tab,
      month: query.month,
      businessId: query.businessId,
      codeId: query.codeId,
      photo: query.photo,
      page: query.page ?? 1,
    });
  }

  /** Spec 039 review: «Exportar», the list with the same filters as a CSV. Declared before `:id`. */
  @Get("purchases/export")
  async exportCsv(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Query(new ZodValidationPipe(auditPurchasesExportQuerySchema))
    query: {
      tab: "invoices" | "all";
      month?: string;
      businessId?: string;
      codeId?: string;
      photo?: "none";
    },
  ): Promise<string> {
    const { name, csv } = await this.purchases.exportCsv(staffCaller(request), query);
    reply.header("content-type", "text/csv; charset=utf-8");
    reply.header("content-disposition", `attachment; filename="guidesk-compras-${name}.csv"`);
    reply.header("cache-control", "no-store");
    return csv;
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

  @Post("purchases/:purchaseId/correct")
  @AdminStepUp()
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  correct(
    @Req() request: FastifyRequest,
    @IdParam("purchaseId") purchaseId: string,
    @Body(new ZodValidationPipe(purchaseCorrectionSchema)) body: PurchaseCorrectionInput,
  ): Promise<AuditPurchaseDetail> {
    return this.changes.correct(staffCaller(request), purchaseId, body);
  }

  @Post("purchases/:purchaseId/cancel")
  @AdminStepUp()
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  cancel(
    @Req() request: FastifyRequest,
    @IdParam("purchaseId") purchaseId: string,
    @Body(new ZodValidationPipe(purchaseCancellationSchema)) body: PurchaseCancellationInput,
  ): Promise<AuditPurchaseDetail> {
    return this.changes.cancel(staffCaller(request), purchaseId, body);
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
