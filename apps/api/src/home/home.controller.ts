import { Controller, Get, Header, Param, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import type { HomeSummary } from "@guidesk/contracts";
import { callerOf } from "../properties/properties.controller.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { HomeService } from "./home.service.js";

/** /api/v1/workspaces/{workspaceId}/home (spec 032a US1, contracts/host-api.md): any member. */
@Controller("v1/workspaces/:workspaceId/home")
export class HomeController {
  constructor(private readonly home: HomeService) {}

  @Get()
  @WorkspaceAction()
  @Header("Cache-Control", "no-store")
  read(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    // The language an extra's name is read in (spec 038), as in the requests list.
    @Query("lang") lang: unknown,
  ): Promise<HomeSummary> {
    return this.home.read(workspaceId, callerOf(request).role, lang === "en" ? "en" : "es");
  }
}
