import { Controller, Get, Header, Query } from "@nestjs/common";
import { adminSummaryQuerySchema, type AdminBadges, type AdminSummary } from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute } from "./admin.guard.js";
import { SummaryService } from "./summary.service.js";

/**
 * «Resumen» (A1, spec 033 US1) and the menu's counts (spec 039): staff only; reads nothing a
 * business or host could change.
 */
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
    },
  ): Promise<AdminSummary> {
    return this.summary.read(query.month);
  }

  /** Spec 039: the counts beside «Compras», «Cobros» and «Cuentas» in the menu. */
  @Get("badges")
  @Header("Cache-Control", "no-store")
  badges(): Promise<AdminBadges> {
    return this.summary.badges();
  }
}
