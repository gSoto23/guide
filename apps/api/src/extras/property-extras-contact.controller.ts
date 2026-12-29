import { Body, Controller, Get, Header, Param, Put, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  propertyExtrasContactPutSchema,
  type PropertyExtrasContact,
  type PropertyExtrasContactPutBody,
} from "@guidesk/contracts";
import { assertUuid } from "../common/ids.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { workspaceCallerOf } from "../properties/properties.controller.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { PropertyExtrasContactService } from "./property-extras-contact.service.js";

/** /api/v1/workspaces/{workspaceId}/properties/{propertyId}/extras-contact (spec 032a Q6). */
@Controller("v1/workspaces/:workspaceId/properties/:propertyId/extras-contact")
export class PropertyExtrasContactController {
  constructor(private readonly contact: PropertyExtrasContactService) {}

  @Get()
  @WorkspaceAction({ support: true })
  @Header("Cache-Control", "no-store")
  get(
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<PropertyExtrasContact> {
    assertUuid(propertyId);
    return this.contact.get(workspaceId, propertyId);
  }

  @Put()
  @WorkspaceAction({ capability: "properties.manage", support: true })
  @Header("Cache-Control", "no-store")
  put(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(propertyExtrasContactPutSchema)) body: PropertyExtrasContactPutBody,
  ): Promise<PropertyExtrasContact> {
    assertUuid(propertyId);
    return this.contact.put(workspaceCallerOf(request), workspaceId, propertyId, body);
  }
}
