import {
  Body,
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  HttpCode,
  Injectable,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  houseCodeSchema,
  houseDataPutSchema,
  houseSavedCodeSchema,
  type HouseCodeBody,
  type HouseCodeSaved,
  type HouseData,
  type HouseDataPutBody,
  type HouseDataSaved,
  type HouseSavedCodeBody,
} from "@guidesk/contracts";
import { MfaGuard, StepUpGuard } from "../auth/step-up.guard.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { callerOf, workspaceCallerOf } from "../properties/properties.controller.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { HouseService, touchesCodes } from "./house.service.js";

const bodyOf = (context: ExecutionContext): unknown =>
  context.switchToHttp().getRequest<FastifyRequest>().body;

/** A recent sign-in, only when the save writes a code (contracts/api.md). */
@Injectable()
class StepUpForCodesGuard extends StepUpGuard implements CanActivate {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    return touchesCodes(bodyOf(context)) ? super.canActivate(context) : true;
  }
}

/** The second factor of locked-field writes, only when the save writes a code. */
@Injectable()
class MfaForCodesGuard extends MfaGuard implements CanActivate {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    return touchesCodes(bodyOf(context)) ? super.canActivate(context) : true;
  }
}

/**
 * A designated code write (spec 044, the auditor's B3 condition 1): a locked-field reveal's role,
 * recent sign-in and second factor, and, in the service, the right to manage properties. Anyone
 * else gets 404.
 */
const CODE_WRITE = {
  capability: "restricted.reveal",
  stepUp: true,
  mfa: true,
  deniedAs: "not_found",
} as const;

/** /api/v1/workspaces/{workspaceId}/properties/{propertyId}/house (spec 026 US2). */
@Controller("v1/workspaces/:workspaceId/properties/:propertyId/house")
export class HouseController {
  constructor(private readonly house: HouseService) {}

  @Get()
  @WorkspaceAction({ support: true })
  get(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<HouseData> {
    return this.house.get(workspaceCallerOf(request), workspaceId, propertyId);
  }

  /** The guards run after the role check, as for property removal. */
  @Put()
  @UseGuards(StepUpForCodesGuard, MfaForCodesGuard)
  @WorkspaceAction({ capability: "properties.manage", support: true })
  put(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(houseDataPutSchema)) body: HouseDataPutBody,
  ): Promise<HouseDataSaved> {
    return this.house.put(workspaceCallerOf(request), workspaceId, propertyId, body);
  }

  /** Spec 044 FR-B05: the interview writes a gate or keybox code, or the Wi-Fi. */
  @Post("code")
  @HttpCode(200)
  @WorkspaceAction(CODE_WRITE)
  saveCode(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(houseCodeSchema)) body: HouseCodeBody,
  ): Promise<HouseCodeSaved> {
    return this.house.saveCode(callerOf(request), workspaceId, propertyId, body);
  }

  /** Spec 044 FR-B07: «Usarlo en la llegada», a saved code for an empty slot. */
  @Post("code/saved")
  @HttpCode(200)
  @WorkspaceAction(CODE_WRITE)
  useSavedCode(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(houseSavedCodeSchema)) body: HouseSavedCodeBody,
  ): Promise<HouseCodeSaved> {
    return this.house.useSavedCode(callerOf(request), workspaceId, propertyId, body);
  }
}
