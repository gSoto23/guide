import { Body, Controller, Get, Param, Put } from "@nestjs/common";
import {
  stayBenefitCodePutSchema,
  type PropertyBenefits,
  type StayBenefitCode,
  type StayBenefitCodePut,
} from "@guidesk/contracts";
import { assertUuid } from "../common/ids.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { BenefitsHostService } from "./benefits-host.service.js";

/** Benefits codes in the host portal (spec 028 contracts/api.md, US6). */
@Controller("v1/workspaces/:workspaceId")
export class BenefitsHostController {
  constructor(private readonly host: BenefitsHostService) {}

  @Put("stays/:stayId/benefit-code")
  @WorkspaceAction({ capability: "properties.manage" })
  extend(
    @Param("workspaceId") workspaceId: string,
    @Param("stayId") stayId: string,
    @Body(new ZodValidationPipe(stayBenefitCodePutSchema)) body: StayBenefitCodePut,
  ): Promise<StayBenefitCode> {
    assertUuid(stayId);
    return this.host.extend(workspaceId, stayId, body.extendedUntil);
  }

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
