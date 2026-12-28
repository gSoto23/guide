import { Controller, Get, Param } from "@nestjs/common";
import type { PropertyBenefits } from "@guidesk/contracts";
import { assertUuid } from "../common/ids.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { BenefitsHostService } from "./benefits-host.service.js";

/**
 * Benefits in the host portal (spec 028 contracts/api.md, US6). The code extension route is gone:
 * every code works to 30 days after checkout (FR-003 as amended 2026-12-27).
 */
@Controller("v1/workspaces/:workspaceId")
export class BenefitsHostController {
  constructor(private readonly host: BenefitsHostService) {}

  @Get("properties/:propertyId/benefits")
  @WorkspaceAction()
  property(
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<PropertyBenefits> {
    assertUuid(propertyId);
    return this.host.property(workspaceId, propertyId);
  }
}
