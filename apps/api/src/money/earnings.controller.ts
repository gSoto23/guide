import { Controller, Get, Header, Param, Query } from "@nestjs/common";
import { earningsQuerySchema, type HostEarnings } from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { EarningsService } from "./earnings.service.js";

/**
 * /api/v1/workspaces/{workspaceId}/earnings (spec 031 US3, contracts/money-api.md): owners and
 * admins only (`earnings.manage`); an invitado gets 403 and anyone outside the workspace 404.
 */
@Controller("v1/workspaces/:workspaceId/earnings")
export class EarningsController {
  constructor(private readonly earnings: EarningsService) {}

  @Get()
  @WorkspaceAction({ capability: "earnings.manage" })
  @Header("Cache-Control", "no-store")
  read(
    @Param("workspaceId") workspaceId: string,
    @Query(new ZodValidationPipe(earningsQuerySchema)) query: { month?: string },
  ): Promise<HostEarnings> {
    return this.earnings.read(workspaceId, query.month);
  }
}
