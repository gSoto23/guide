import { Controller, Get, Param, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  analyticsQuerySchema,
  type AnalyticsQuery,
  type AnalyticsSummary,
} from "@guidesk/contracts";
import type { AnalyticsPeriod } from "@guidesk/domain";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { callerOf } from "../properties/properties.controller.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { AnalyticsService } from "./analytics.service.js";

/**
 * Every member who can see conversations (owners, admins, agents) sees analytics (FR-002); the
 * earnings figure only reaches members who may see earnings (spec 032c FR-005).
 */
const HANDLE = { capability: "conversations.handle" } as const;

const periodOf = (value: "7" | "30" | "90") => Number(value) as AnalyticsPeriod;

/** /api/v1/workspaces/{ws}/analytics (feature 010 contracts). */
@Controller("v1/workspaces/:workspaceId/analytics")
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get()
  @WorkspaceAction(HANDLE)
  summary(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Query(new ZodValidationPipe(analyticsQuerySchema)) query: AnalyticsQuery,
  ): Promise<AnalyticsSummary> {
    return this.analytics.summary(
      workspaceId,
      callerOf(request).role,
      periodOf(query.period),
      query.propertyId,
    );
  }
}
