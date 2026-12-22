import { Body, Controller, Get, HttpCode, Param, Patch, Post, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  regeneratePropertyLinkSchema,
  replaceTvLinkSchema,
  shareSettingsSchema,
  stayMessageSchema,
  type ShareOverview,
  type StayMessage,
  type StayMessageBody,
  type ShareSettingsBody,
  type StayLinkCopy,
  type TvLinkCopy,
  type TvPairingWindow,
} from "@guidesk/contracts";
import { assertUuid } from "../common/ids.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { callerOf } from "../properties/properties.controller.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { ShareService } from "./share.service.js";

const MANAGE = { capability: "properties.manage" } as const;
/** A stay link shows codes to whoever opens it: owners and admins, after a recent sign-in. */
const STAY_LINKS = { capability: "restricted.reveal", stepUp: true } as const;
const STAY_LINKS_NO_STEP_UP = { capability: "restricted.reveal" } as const;

/** /api/v1/workspaces/{workspaceId}/properties/{propertyId}/share (feature 004 contract). */
@Controller("v1/workspaces/:workspaceId/properties/:propertyId/share")
export class ShareController {
  constructor(private readonly share: ShareService) {}

  @Get()
  @WorkspaceAction()
  overview(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<ShareOverview> {
    return this.share.overview(callerOf(request), workspaceId, propertyId);
  }

  @Post("property-link/regenerate")
  @HttpCode(200)
  @WorkspaceAction(MANAGE)
  regenerate(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(regeneratePropertyLinkSchema)) _body: { confirm: true },
  ): Promise<ShareOverview["propertyLink"]> {
    return this.share.regeneratePropertyLink(callerOf(request), workspaceId, propertyId);
  }

  @Post("stays/:stayId/link")
  @HttpCode(200)
  @WorkspaceAction(STAY_LINKS)
  copyStayLink(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("stayId") stayId: string,
  ): Promise<StayLinkCopy> {
    assertUuid(stayId);
    return this.share.copyStayLink(callerOf(request), workspaceId, propertyId, stayId);
  }

  @Post("stays/:stayId/link/regenerate")
  @HttpCode(200)
  @WorkspaceAction(STAY_LINKS)
  regenerateStayLink(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("stayId") stayId: string,
  ): Promise<StayLinkCopy> {
    assertUuid(stayId);
    return this.share.regenerateStayLink(callerOf(request), workspaceId, propertyId, stayId);
  }

  @Post("stays/:stayId/link/revoke")
  @HttpCode(204)
  @WorkspaceAction(STAY_LINKS_NO_STEP_UP)
  async revokeStayLink(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("stayId") stayId: string,
  ): Promise<void> {
    assertUuid(stayId);
    await this.share.revokeStayLink(callerOf(request), workspaceId, propertyId, stayId);
  }

  /**
   * Spec 040 Part I: the TV link opens the guide of whoever is staying, so copying it, changing it
   * and letting another TV pair need what copying a stay link needs; «Quitar» only takes access
   * away, like revoking a stay link.
   */
  @Post("tv/link")
  @HttpCode(200)
  @WorkspaceAction(STAY_LINKS)
  copyTvLink(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<TvLinkCopy> {
    return this.share.copyTvLink(callerOf(request), workspaceId, propertyId);
  }

  @Post("tv/link/replace")
  @HttpCode(200)
  @WorkspaceAction(STAY_LINKS)
  replaceTvLink(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(replaceTvLinkSchema)) _body: { confirm: true },
  ): Promise<TvLinkCopy> {
    return this.share.replaceTvLink(callerOf(request), workspaceId, propertyId);
  }

  @Post("tv/pairing")
  @HttpCode(200)
  @WorkspaceAction(STAY_LINKS)
  openTvPairing(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<TvPairingWindow> {
    return this.share.openTvPairing(callerOf(request), workspaceId, propertyId);
  }

  @Post("tv/screens/:screenId/remove")
  @HttpCode(204)
  @WorkspaceAction(STAY_LINKS_NO_STEP_UP)
  async removeTvScreen(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("screenId") screenId: string,
  ): Promise<void> {
    assertUuid(screenId);
    await this.share.removeTvScreen(callerOf(request), workspaceId, propertyId, screenId);
  }

  @Patch("settings")
  @WorkspaceAction(MANAGE)
  settings(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(shareSettingsSchema)) body: ShareSettingsBody,
  ): Promise<{ requireConfirmationCode: boolean }> {
    return this.share.setSettings(
      callerOf(request),
      workspaceId,
      propertyId,
      body.requireConfirmationCode,
    );
  }

  /** The stay message carries the stay link, so it needs a recent sign-in like copying it. */
  @Post("stays/:stayId/message")
  @HttpCode(200)
  @WorkspaceAction(STAY_LINKS)
  stayMessage(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("stayId") stayId: string,
    @Body(new ZodValidationPipe(stayMessageSchema)) body: StayMessageBody,
  ): Promise<StayMessage> {
    assertUuid(stayId);
    return this.share.stayMessage(
      callerOf(request),
      workspaceId,
      propertyId,
      stayId,
      body.language,
      body.withValues,
    );
  }
}
