import { Controller, Get, Param, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  previewQuerySchema,
  versionNumberSchema,
  type GuidePreview,
  type PreviewQuery,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { GuidePreviewService } from "./guide-preview.service.js";

/**
 * The guide's preview and one version's content (feature 003 contract; spec 032c R2): the guest
 * page's data for a member, under the guide's routes. It lives with the guest module because it
 * builds the guest page as the guest route does.
 */
const inSupport = (request: FastifyRequest): boolean => request.workspaceRole === "support";

@Controller("v1/workspaces/:workspaceId/properties/:propertyId/guide")
export class GuidePreviewController {
  constructor(private readonly previews: GuidePreviewService) {}

  @Get("preview")
  @WorkspaceAction({ support: true })
  preview(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Query(new ZodValidationPipe(previewQuerySchema)) query: PreviewQuery,
  ): Promise<GuidePreview> {
    return this.previews.preview(workspaceId, propertyId, query, inSupport(request));
  }

  @Get("versions/:number")
  @WorkspaceAction({ support: true })
  version(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("number", new ZodValidationPipe(versionNumberSchema)) number: string,
    @Query(new ZodValidationPipe(previewQuerySchema.pick({ lang: true })))
    query: { lang?: "es" | "en" },
  ): Promise<GuidePreview> {
    return this.previews.preview(
      workspaceId,
      propertyId,
      { source: number, ...query },
      inSupport(request),
    );
  }
}
