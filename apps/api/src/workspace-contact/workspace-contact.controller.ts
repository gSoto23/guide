import { Body, Controller, Get, Param, Put, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  workspaceContactPutSchema,
  type WorkspaceContact,
  type WorkspaceContactPutBody,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { callerOf } from "../properties/properties.controller.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { WorkspaceContactService } from "./workspace-contact.service.js";

/** /api/v1/workspaces/{workspaceId}/contact (spec 026 US3, contracts/api.md). */
@Controller("v1/workspaces/:workspaceId/contact")
export class WorkspaceContactController {
  constructor(private readonly contact: WorkspaceContactService) {}

  @Get()
  @WorkspaceAction()
  get(@Param("workspaceId") workspaceId: string): Promise<WorkspaceContact> {
    return this.contact.get(workspaceId);
  }

  @Put()
  @WorkspaceAction({ capability: "workspace.settings" })
  put(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(workspaceContactPutSchema)) body: WorkspaceContactPutBody,
  ): Promise<WorkspaceContact> {
    return this.contact.put(callerOf(request), workspaceId, body);
  }
}
