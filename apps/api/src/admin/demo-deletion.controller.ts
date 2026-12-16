import { Controller, Delete, HttpCode, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import type { WorkspaceDeletionResponse } from "@guidesk/contracts";
import { AdminRoute, AdminStepUp } from "./admin.guard.js";
import { staffCaller } from "./caller.js";
import { DemoDeletionService } from "./demo-deletion.service.js";
import { IdParam } from "./params.js";

/**
 * `DELETE /api/v1/admin/accounts/:workspaceId/demo` (spec 037 FR-010): like making a demo, it needs
 * a passkey confirmation in the last 10 minutes.
 */
@Controller("v1/admin")
@AdminRoute()
export class DemoDeletionController {
  constructor(private readonly demos: DemoDeletionService) {}

  @Delete("accounts/:workspaceId/demo")
  @AdminStepUp()
  @HttpCode(202)
  remove(
    @Req() request: FastifyRequest,
    @IdParam("workspaceId") workspaceId: string,
  ): Promise<WorkspaceDeletionResponse> {
    return this.demos.schedule(staffCaller(request), workspaceId);
  }
}
