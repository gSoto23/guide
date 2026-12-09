import {
  Body,
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  Injectable,
  Param,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  houseDataPutSchema,
  type HouseData,
  type HouseDataPutBody,
  type HouseDataSaved,
} from "@guidesk/contracts";
import { MfaGuard, StepUpGuard } from "../auth/step-up.guard.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { callerOf } from "../properties/properties.controller.js";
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

/** /api/v1/workspaces/{workspaceId}/properties/{propertyId}/house (spec 026 US2). */
@Controller("v1/workspaces/:workspaceId/properties/:propertyId/house")
export class HouseController {
  constructor(private readonly house: HouseService) {}

  @Get()
  @WorkspaceAction()
  get(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<HouseData> {
    return this.house.get(callerOf(request), workspaceId, propertyId);
  }

  /** The guards run after the role check, as for property removal. */
  @Put()
  @UseGuards(StepUpForCodesGuard, MfaForCodesGuard)
  @WorkspaceAction({ capability: "properties.manage" })
  put(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(houseDataPutSchema)) body: HouseDataPutBody,
  ): Promise<HouseDataSaved> {
    return this.house.put(callerOf(request), workspaceId, propertyId, body);
  }
}
