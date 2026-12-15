import { Body, Controller, Get, Header, HttpCode, Post, Query, Req, Res } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  payoutBatchPaidSchema,
  payoutDetailsRequestSchema,
  payoutsQuerySchema,
  type AdminPayoutBatch,
  type AdminPayouts,
  type PayoutBatchPaidInput,
  type PayoutDetailsRequestInput,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute, AdminStepUp } from "./admin.guard.js";
import { staffCaller } from "./caller.js";
import { IdParam } from "./params.js";
import { PayoutsService } from "./payouts.service.js";

/**
 * «Pagos a hosts» (spec 031 US5, A6; contracts/money-api.md): staff only. The bank export and
 * «Marcar como pagados» move money, so they need a passkey confirmation in the last 10 minutes
 * (`AdminStepUp`); «Pedir datos» does not.
 */
@Controller("v1/admin/payouts")
@AdminRoute()
export class PayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  list(
    @Query(new ZodValidationPipe(payoutsQuerySchema)) query: { includeDemo?: "true" | "false" },
  ): Promise<AdminPayouts> {
    return this.payouts.list(query.includeDemo === "true");
  }

  @Post("request-details")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  requestDetails(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(payoutDetailsRequestSchema)) body: PayoutDetailsRequestInput,
  ): Promise<{ requestedAt: string }> {
    return this.payouts.requestDetails(staffCaller(request), body.workspaceId);
  }

  @Post("export")
  @AdminStepUp()
  @HttpCode(200)
  async exportCsv(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<string> {
    const { payoutOn, csv } = await this.payouts.exportCsv(staffCaller(request));
    reply.header("content-type", "text/csv; charset=utf-8");
    reply.header("content-disposition", `attachment; filename="guidesk-pagos-${payoutOn}.csv"`);
    reply.header("cache-control", "no-store");
    return csv;
  }

  @Post("batches/:batchId/paid")
  @AdminStepUp()
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  markPaid(
    @Req() request: FastifyRequest,
    @IdParam("batchId") batchId: string,
    @Body(new ZodValidationPipe(payoutBatchPaidSchema)) body: PayoutBatchPaidInput,
  ): Promise<AdminPayoutBatch> {
    return this.payouts.markPaid(staffCaller(request), batchId, body);
  }
}
