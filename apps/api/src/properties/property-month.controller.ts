import { Controller, Get, Header, Param, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import type { PropertyMonth } from "@guidesk/contracts";
import { assertUuid } from "../common/ids.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { callerOf } from "./properties.controller.js";
import { PropertyMonthService } from "./property-month.service.js";

/** /api/v1/workspaces/{workspaceId}/properties/{propertyId}/month (spec 032a FR-019). */
@Controller("v1/workspaces/:workspaceId/properties/:propertyId/month")
export class PropertyMonthController {
  constructor(private readonly months: PropertyMonthService) {}

  @Get()
  @WorkspaceAction()
  @Header("Cache-Control", "no-store")
  read(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<PropertyMonth> {
    assertUuid(propertyId);
    return this.months.read(workspaceId, callerOf(request).role, propertyId);
  }
}
