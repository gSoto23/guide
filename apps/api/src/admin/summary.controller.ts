import { Controller, Get, Header, Query } from "@nestjs/common";
import { adminSummaryQuerySchema, type AdminSummary } from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute } from "./admin.guard.js";
import { SummaryService } from "./summary.service.js";

/** «Resumen» (A1, spec 033 US1): staff only; reads nothing a business or host could change. */
@Controller("v1/admin")
@AdminRoute()
export class SummaryController {
  constructor(private readonly summary: SummaryService) {}

  @Get("summary")
  @Header("Cache-Control", "no-store")
  read(
    @Query(new ZodValidationPipe(adminSummaryQuerySchema))
    query: {
      month?: string;
      includeDemo?: "true" | "false";
    },
  ): Promise<AdminSummary> {
    return this.summary.read(query.month, query.includeDemo === "true");
  }
}
