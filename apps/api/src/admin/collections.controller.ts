import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  collectionsListQuerySchema,
  collectionsQuerySchema,
  statementCallSchema,
  statementPaymentSchema,
  type AdminCollections,
  type AdminStatementRow,
  type StatementPaymentInput,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute, AdminStepUp } from "./admin.guard.js";
import { staffCaller } from "./caller.js";
import { CollectionsService } from "./collections.service.js";
import { IdParam } from "./params.js";

/**
 * «Cobros a comercios» (spec 031 US2, A5; contracts/money-api.md): staff only. Recording or
 * undoing a payment moves money, so it needs a passkey confirmation in the last 10 minutes
 * (`AdminStepUp`); a call note and the accounting export do not.
 */
@Controller("v1/admin")
@AdminRoute()
export class CollectionsController {
  constructor(private readonly collections: CollectionsService) {}

  @Get("collections")
  @Header("Cache-Control", "no-store")
  list(
    @Query(new ZodValidationPipe(collectionsListQuerySchema))
    query: {
      month?: string;
      includeDemo?: "true" | "false";
    },
  ): Promise<AdminCollections> {
    return this.collections.list(query.month, query.includeDemo === "true");
  }

  @Get("collections/export")
  async exportCsv(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Query(new ZodValidationPipe(collectionsQuerySchema)) query: { month?: string },
  ): Promise<string> {
    const { month, csv } = await this.collections.exportCsv(staffCaller(request), query.month);
    reply.header("content-type", "text/csv; charset=utf-8");
    reply.header("content-disposition", `attachment; filename="guidesk-cobros-${month}.csv"`);
    reply.header("cache-control", "no-store");
    return csv;
  }

  @Post("statements/:statementId/payment")
  @AdminStepUp()
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  markPaid(
    @Req() request: FastifyRequest,
    @IdParam("statementId") statementId: string,
    @Body(new ZodValidationPipe(statementPaymentSchema)) body: StatementPaymentInput,
  ): Promise<AdminStatementRow> {
    return this.collections.markPaid(staffCaller(request), statementId, body);
  }

  @Delete("statements/:statementId/payment")
  @AdminStepUp()
  @Header("Cache-Control", "no-store")
  undoPayment(
    @Req() request: FastifyRequest,
    @IdParam("statementId") statementId: string,
  ): Promise<AdminStatementRow> {
    return this.collections.undoPayment(staffCaller(request), statementId);
  }

  @Post("statements/:statementId/call")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  recordCall(
    @Req() request: FastifyRequest,
    @IdParam("statementId") statementId: string,
    @Body(new ZodValidationPipe(statementCallSchema)) body: { note: string },
  ): Promise<AdminStatementRow> {
    return this.collections.recordCall(staffCaller(request), statementId, body.note);
  }
}
