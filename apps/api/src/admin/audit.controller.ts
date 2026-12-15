import { Body, Controller, Get, Header, HttpCode, Post, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  auditNoteSchema,
  auditWarningsQuerySchema,
  missingReportsQuerySchema,
  type AuditNoteInput,
  type AuditPage,
  type AuditWarningRow,
  type AuditWarningsPage,
  type MissingReportRow,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute, AdminStepUp } from "./admin.guard.js";
import { AuditService } from "./audit.service.js";
import { staffCaller } from "./caller.js";
import { IdParam } from "./params.js";

/**
 * «Compras y auditoría» (A4, spec 033 US2 and US4): warnings and missing-purchase reports, staff
 * only. Lifting a business's pause changes who can validate codes, so it needs a passkey
 * confirmation in the last 10 minutes (FR-016); reviews do not.
 */
@Controller("v1/admin")
@AdminRoute()
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get("warnings")
  @Header("Cache-Control", "no-store")
  warnings(
    @Query(new ZodValidationPipe(auditWarningsQuerySchema))
    query: {
      status?: "open" | "reviewed";
      page?: number;
      includeDemo?: "true" | "false";
    },
  ): Promise<AuditWarningsPage> {
    return this.audit.warnings(
      query.status ?? "open",
      query.page ?? 1,
      query.includeDemo === "true",
    );
  }

  @Post("warnings/:warningId/review")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  reviewWarning(
    @Req() request: FastifyRequest,
    @IdParam("warningId") warningId: string,
    @Body(new ZodValidationPipe(auditNoteSchema)) body: AuditNoteInput,
  ): Promise<AuditWarningRow> {
    return this.audit.reviewWarning(staffCaller(request), warningId, body.note);
  }

  @Post("businesses/:businessId/pause/lift")
  @AdminStepUp()
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  liftPause(
    @Req() request: FastifyRequest,
    @IdParam("businessId") businessId: string,
  ): Promise<{ lifted: true }> {
    return this.audit.liftPause(staffCaller(request), businessId);
  }

  @Get("missing-reports")
  @Header("Cache-Control", "no-store")
  reports(
    @Query(new ZodValidationPipe(missingReportsQuerySchema))
    query: {
      status?: "pending" | "reviewed";
      page?: number;
      includeDemo?: "true" | "false";
    },
  ): Promise<AuditPage<MissingReportRow>> {
    return this.audit.reports(
      query.status ?? "pending",
      query.page ?? 1,
      query.includeDemo === "true",
    );
  }

  @Post("missing-reports/:reportId/review")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  reviewReport(
    @Req() request: FastifyRequest,
    @IdParam("reportId") reportId: string,
    @Body(new ZodValidationPipe(auditNoteSchema)) body: AuditNoteInput,
  ): Promise<MissingReportRow> {
    return this.audit.reviewReport(staffCaller(request), reportId, body.note);
  }
}
